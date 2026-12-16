const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const STORE_PATH = path.join(__dirname, '..', 'data', 'store.json');
if (fs.existsSync(STORE_PATH)) fs.unlinkSync(STORE_PATH);

const { app } = require('../server');

let server;
let baseUrl;
let adminToken = '';
let customerToken = '';

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  if (fs.existsSync(STORE_PATH)) fs.unlinkSync(STORE_PATH);
});

async function api(route, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const resp = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers,
    body: options.body instanceof FormData
      ? options.body
      : (options.body ? JSON.stringify(options.body) : undefined)
  });
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: resp.status, ok: resp.ok, data: json };
}

test('Health & system config status endpoints return valid integration modes', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const cfg = await api('/api/config/status');
  assert.equal(cfg.status, 200);
  assert.ok(['gemini', 'openai', 'simulation'].includes(cfg.data.ai.provider));
  assert.ok(['razorpay_test', 'simulation'].includes(cfg.data.payments.gateway));
});

test('Static frontend assets serve cleanly without 404s', async () => {
  for (const p of ['/', '/index.html', '/css/app.css', '/js/app.js', '/js/auth_pages.js', '/js/shop.js', '/js/family.js', '/js/moment.js', '/js/wallet.js', '/js/claims.js', '/js/admin.js', '/js/presenter.js']) {
    const resp = await fetch(`${baseUrl}${p}`);
    assert.equal(resp.status, 200, `Expected 200 for ${p}`);
  }
});

test('Auth me returns unauthenticated when no token is supplied', async () => {
  const me = await api('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.authenticated, false);
  assert.equal(me.data.user, null);
});

test('Auth registration, login, and RBAC enforcement on Admin APIs', async () => {
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Test Merchant QA',
      email: 'qa.merchant@test.local',
      password: 'StrongPassword#2026',
      role: 'merchant'
    }
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.token);

  // Non-admin must be blocked from /api/admin/overview
  const forbidden = await api('/api/admin/overview', { token: reg.data.token });
  assert.equal(forbidden.status, 403);

  // Demo switch to customer & admin
  const custSwitch = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
  assert.equal(custSwitch.status, 200);
  customerToken = custSwitch.data.token;

  const admSwitch = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'admin' } });
  assert.equal(admSwitch.status, 200);
  adminToken = admSwitch.data.token;

  const adminOk = await api('/api/admin/overview', { token: adminToken });
  assert.equal(adminOk.status, 200);
  assert.ok(adminOk.data.metrics.usersCount >= 4);
});

test('Shop AI: sample media scan, image upload, and manual inventory editing', async () => {
  const sampleScan = await api('/api/shop/analyze-media', {
    method: 'POST',
    token: customerToken,
    body: { sample: true }
  });
  assert.equal(sampleScan.status, 200);
  assert.ok(sampleScan.data.record.items.length >= 4);
  assert.ok(sampleScan.data.disclaimer.toLowerCase().includes('estimate'));

  // Test real multipart image upload
  const fd = new FormData();
  const fakePng = new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' });
  fd.append('media', fakePng, 'electronics-shelf.png');
  const uploadRes = await api('/api/shop/analyze-media', {
    method: 'POST',
    token: customerToken,
    body: fd
  });
  assert.equal(uploadRes.status, 200);
  const invId = uploadRes.data.record.id;

  // Edit quantities manually and verify total recalculation
  const editedItems = uploadRes.data.record.items.map((it, i) => (
    i === 0 ? { ...it, qty: 10, unitPriceInr: 5000 } : it
  ));
  const expectedTotal = editedItems.reduce((s, r) => s + r.qty * r.unitPriceInr, 0);

  const editRes = await api(`/api/shop/inventory/${invId}`, {
    method: 'PUT',
    token: customerToken,
    body: { items: editedItems, isUserVerified: true }
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.record.totalValuationInr, expectedTotal);
  assert.equal(editRes.data.record.isUserVerified, true);
});

test('Family AI: multilingual EN/HI/KN responses, waiting period flags, and policy document upload', async () => {
  for (const lang of ['en', 'hi', 'kn']) {
    const res = await api('/api/family/chat', {
      method: 'POST',
      token: customerToken,
      body: { question: 'Is diabetes covered?', lang }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.flagWaitingPeriod, true);
    assert.ok(res.data.answer.length > 10);
  }

  // Unavailable topic check (must not invent coverage)
  const unknown = await api('/api/family/chat', {
    method: 'POST',
    token: customerToken,
    body: { question: 'Does this cover luxury yacht damage in Europe?', lang: 'en' }
  });
  assert.equal(unknown.status, 200);
  assert.match(unknown.data.answer, /not listed|unavailable|full insurer/i);

  // Assistant endpoint handles greetings, shop cover, and pricing questions
  const greet = await api('/api/assistant/chat', {
    method: 'POST',
    token: customerToken,
    body: { question: 'Hello', lang: 'en' }
  });
  assert.equal(greet.status, 200);
  assert.match(greet.data.answer, /Raksha AI/i);

  const shopQ = await api('/api/assistant/chat', {
    method: 'POST',
    token: customerToken,
    body: { question: 'How does Shop stock cover work?', lang: 'en' }
  });
  assert.equal(shopQ.status, 200);
  assert.match(shopQ.data.answer, /fire|burglary|forced entry/i);

  const priceQ = await api('/api/assistant/chat', {
    method: 'POST',
    token: customerToken,
    body: { question: 'What is the family bundle price?', lang: 'hi' }
  });
  assert.equal(priceQ.status, 200);
  assert.match(priceQ.data.answer, /1,199/);

  // Policy text upload & parsing
  const fd = new FormData();
  const policyText = 'Hospital Cash Benefit: Rs 1000 per day up to 30 days.\nWaiting Period: 24 months for pre-existing diabetes.\nExclusion: Cosmetic surgery and OPD not covered.\nRequired Documents: Discharge summary and itemized hospital bill.';
  fd.append('policyPdf', new Blob([policyText], { type: 'text/plain' }), 'sample-policy.txt');
  const pdfRes = await api('/api/family/analyze-policy-pdf', {
    method: 'POST',
    token: customerToken,
    body: fd
  });
  assert.equal(pdfRes.status, 200);
  assert.ok(pdfRes.data.summary.exclusions.length >= 1);
  assert.ok(pdfRes.data.summary.waitingPeriods.length >= 1);
});

test('Context-Aware Engine: medical distress suppression, travel offer, and consent preferences', async () => {
  const med = await api('/api/moment/evaluate', {
    method: 'POST',
    token: customerToken,
    body: { merchantOrTitle: 'Apollo Hospital Pharmacy', amountInr: 4200 }
  });
  assert.equal(med.status, 200);
  assert.equal(med.data.recommendation.decision, 'suppressed');
  assert.equal(med.data.recommendation.safeguardTriggered, 'distress_suppression');

  const bus = await api('/api/moment/evaluate', {
    method: 'POST',
    token: customerToken,
    body: { merchantOrTitle: 'Overnight Bus Ticket Mysuru to Bengaluru', amountInr: 550 }
  });
  assert.equal(bus.status, 200);
  assert.equal(bus.data.recommendation.decision, 'offered');
  assert.ok(bus.data.recommendation.explanation.includes('never pre-ticked'));
});

test('Consent, Payment order/failure/verification, Wallet download, and AI Claim document extraction', async () => {
  // Consent validation rejects unchecked consent
  const badConsent = await api('/api/consent', {
    method: 'POST',
    token: customerToken,
    body: { track: 'family', exclusionsAcknowledged: false, dataSharingAgreed: true }
  });
  assert.equal(badConsent.status, 400);

  const okConsent = await api('/api/consent', {
    method: 'POST',
    token: customerToken,
    body: { track: 'family', exclusionsAcknowledged: true, dataSharingAgreed: true }
  });
  assert.equal(okConsent.status, 201);

  // Payment failure must NOT issue a policy
  const failOrder = await api('/api/payments/create-order', {
    method: 'POST',
    token: customerToken,
    body: { productId: 'prod_moment_transit' }
  });
  assert.equal(failOrder.status, 201);
  const failRes = await api('/api/payments/simulate-fail', {
    method: 'POST',
    token: customerToken,
    body: { orderId: failOrder.data.order.id }
  });
  assert.equal(failRes.status, 200);
  assert.equal(failRes.data.policyIssued, false);

  // Verified payment issues policy
  const orderRes = await api('/api/payments/create-order', {
    method: 'POST',
    token: customerToken,
    body: { productId: 'prod_family_bundle' }
  });
  assert.equal(orderRes.status, 201);

  const verifyRes = await api('/api/payments/verify', {
    method: 'POST',
    token: customerToken,
    body: { orderId: orderRes.data.order.id, paymentId: 'pay_qa_001' }
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.verified, true);
  assert.ok(verifyRes.data.policy.policyNumber.startsWith('RK-FM-'));

  // Wallet & document download
  const wallet = await api('/api/wallet/policies', { token: customerToken });
  assert.equal(wallet.status, 200);
  const polId = verifyRes.data.policy.id;
  const dl = await api(`/api/wallet/policies/${polId}/document`, { token: customerToken });
  assert.equal(dl.status, 200);
  assert.match(dl.data, /PAYTM RAKSHA — POLICY INFORMATION SUMMARY/);

  // Create Claim & upload supporting doc
  const claimRes = await api('/api/claims', {
    method: 'POST',
    token: customerToken,
    body: {
      policyId: polId,
      incidentDate: '2026-12-15',
      claimedAmountInr: 2000,
      incidentSummary: 'Admitted 2 days at City General Hospital for viral infection.'
    }
  });
  assert.equal(claimRes.status, 201);
  assert.ok(claimRes.data.claim.missingDocuments.length >= 1);

  const docFd = new FormData();
  docFd.append('documentType', 'Discharge Summary');
  docFd.append('document', new Blob(['City General Hospital\nAdmitted 2 days\nBill Rs 4500\nDate 2026-12-15'], { type: 'text/plain' }), 'discharge.txt');
  const upDoc = await api(`/api/claims/${claimRes.data.claim.id}/documents`, {
    method: 'POST',
    token: customerToken,
    body: docFd
  });
  assert.equal(upDoc.status, 201);
  assert.equal(upDoc.data.document.extractedFields.detectedAmountInr, 4500);
});

test('Admin POSP shopkeeper verification & user status toggle', async () => {
  const verifyShop = await api('/api/admin/shops/shop_anita_elec/verify', {
    method: 'POST',
    token: adminToken,
    body: { pospVerified: true }
  });
  assert.equal(verifyShop.status, 200);
  assert.equal(verifyShop.data.shop.pospVerified, true);

  const toggleUser = await api('/api/admin/users/usr_merchant_anita', {
    method: 'PATCH',
    token: adminToken,
    body: { isActive: false }
  });
  assert.equal(toggleUser.status, 200);
  assert.equal(toggleUser.data.user.isActive, false);
});

test('Dashboard, login flow, and moment preferences APIs work end-to-end', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'ramesh@kirana.demo', password: 'RakshaDemo@2026' }
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.role, 'merchant');

  const phoneLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: '9845011223', password: 'RakshaDemo@2026' }
  });
  assert.equal(phoneLogin.status, 200);
  assert.equal(phoneLogin.data.user.email, 'ramesh@kirana.demo');

  const dash = await api('/api/dashboard', { token: login.data.token });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.products.length >= 4);

  const prefUpdate = await api('/api/moment/preferences', {
    method: 'PUT',
    token: customerToken,
    body: { maxOffersPerWeek: 4, suppressMedicalDistress: true }
  });
  assert.equal(prefUpdate.status, 200);
  assert.equal(prefUpdate.data.preferences.maxOffersPerWeek, 4);
});
