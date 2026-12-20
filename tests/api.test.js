const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const STORE_PATH = path.join(__dirname, '..', 'data', 'store.json');
if (fs.existsSync(STORE_PATH)) fs.unlinkSync(STORE_PATH);

const { app } = require('../server');
const { analyzePolicyPdfText } = require('../services/ai');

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

test('Policy analyzer filters generic legal boilerplate from claim documents', () => {
  const result = analyzePolicyPdfText({
    filename: 'sample-policy.pdf',
    rawText: [
      'Claim Checklist:',
      'I Tel.: +91 22 42412000 | www.example-insurer.in',
      'Other document which shall be the basis of this contract is incorporated herein.',
      'The date of discharge from the Hospital where treatment may have been taken.',
      'Disease / Illness means a condition affecting the general well being.',
      'Required documents: Discharge Summary, itemized hospital bill, completed claim form and bank account.'
    ].join('\n')
  });

  assert.equal(result.summary.claimChecklist.length, 1);
  assert.match(result.summary.claimChecklist[0], /Discharge Summary/);
  assert.doesNotMatch(result.summary.claimChecklist[0], /www\.|Tel\.|Disease|incorporated/i);

  const noChecklist = analyzePolicyPdfText({
    filename: 'policy-without-checklist.pdf',
    rawText: 'Other document which shall form part of this contract. The insurer telephone number is listed above.'
  });
  assert.deepEqual(noChecklist.summary.claimChecklist, ['No specific claim documents detected in the extracted policy text.']);
  assert.ok(noChecklist.unavailableSections.includes('Claim documents'));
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
  assert.match(greet.data.answer, /Kavach AI/i);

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

  const approvalAudit = await api('/api/admin/overview', { token: adminToken });
  const purchaseLog = approvalAudit.data.auditLogs.find((entry) => entry.action === 'CUSTOMER_INSURANCE_APPROVED');
  assert.ok(purchaseLog);
  assert.equal(purchaseLog.actorName, 'Lakshmi Devi');
  assert.equal(purchaseLog.details.policyNumber, verifyRes.data.policy.policyNumber);
  assert.equal(purchaseLog.details.productTitle, verifyRes.data.policy.title);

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

  const otherUser = await api('/api/auth/demo-switch', {
    method: 'POST',
    body: { role: 'merchant' }
  });
  const forbiddenRemoval = await api(`/api/claims/${claimRes.data.claim.id}/documents/${upDoc.data.document.id}`, {
    method: 'DELETE',
    token: otherUser.data.token
  });
  assert.equal(forbiddenRemoval.status, 403);

  const removeDoc = await api(`/api/claims/${claimRes.data.claim.id}/documents/${upDoc.data.document.id}`, {
    method: 'DELETE',
    token: customerToken
  });
  assert.equal(removeDoc.status, 200);
  assert.equal(removeDoc.data.removedDocumentId, upDoc.data.document.id);
  assert.ok(removeDoc.data.claim.missingDocuments.length >= upDoc.data.claim.missingDocuments.length);
  assert.ok(!removeDoc.data.claim.documents.some((doc) => doc.id === upDoc.data.document.id));

  const claims = await api('/api/claims', { token: customerToken });
  const transitPolicy = claims.data.policies.find((policy) => policy.track === 'moment');
  assert.ok(transitPolicy);
  const transitClaim = await api('/api/claims', {
    method: 'POST',
    token: customerToken,
    body: {
      policyId: transitPolicy.id,
      incidentDate: '2026-12-19',
      claimedAmountInr: 1000,
      incidentSummary: 'Injured during the booked overnight bus trip and received hospital care.'
    }
  });
  assert.equal(transitClaim.status, 201);

  for (const documentType of ['Bus / Travel Ticket Confirmation', 'Emergency / Hospital Treatment Note', 'Bank Account Verification']) {
    const tripDoc = new FormData();
    tripDoc.append('documentType', documentType);
    tripDoc.append('document', new Blob([`${documentType}: sample test document`], { type: 'text/plain' }), 'trip-claim.txt');
    const upload = await api(`/api/claims/${transitClaim.data.claim.id}/documents`, {
      method: 'POST',
      token: customerToken,
      body: tripDoc
    });
    assert.equal(upload.status, 201);
  }
  const completedTransitClaim = await api('/api/claims', { token: customerToken });
  const updatedTransitClaim = completedTransitClaim.data.claims.find((claim) => claim.id === transitClaim.data.claim.id);
  assert.deepEqual(updatedTransitClaim.missingDocuments, []);
  assert.equal(updatedTransitClaim.status, 'under_insurer_review');

  const forbiddenDecision = await api(`/api/admin/claims/${updatedTransitClaim.id}/decision`, {
    method: 'PATCH',
    token: customerToken,
    body: { decision: 'approved', note: 'Insurer approved' }
  });
  assert.equal(forbiddenDecision.status, 403);

  const missingDecisionNote = await api(`/api/admin/claims/${updatedTransitClaim.id}/decision`, {
    method: 'PATCH',
    token: adminToken,
    body: { decision: 'approved', note: 'No' }
  });
  assert.equal(missingDecisionNote.status, 400);

  const approval = await api(`/api/admin/claims/${updatedTransitClaim.id}/decision`, {
    method: 'PATCH',
    token: adminToken,
    body: { decision: 'approved', note: 'Insurer approved the submitted claim.' }
  });
  assert.equal(approval.status, 200);
  assert.equal(approval.data.claim.status, 'approved');
  assert.equal(approval.data.claim.decisionNote, 'Insurer approved the submitted claim.');

  const customerClaimsAfterApproval = await api('/api/claims', { token: customerToken });
  assert.equal(customerClaimsAfterApproval.data.claims.find((claim) => claim.id === updatedTransitClaim.id).status, 'approved');
  const claimDecisionAudit = await api('/api/admin/overview', { token: adminToken });
  assert.ok(claimDecisionAudit.data.auditLogs.some((entry) => (
    entry.action === 'CLAIM_APPROVED_BY_ADMIN' && entry.resourceId === updatedTransitClaim.id
  )));

  const duplicateDecision = await api(`/api/admin/claims/${updatedTransitClaim.id}/decision`, {
    method: 'PATCH',
    token: adminToken,
    body: { decision: 'rejected', note: 'Change the prior decision.' }
  });
  assert.equal(duplicateDecision.status, 409);

  const rejectedClaim = await api('/api/claims', {
    method: 'POST',
    token: customerToken,
    body: {
      policyId: transitPolicy.id,
      incidentDate: '2026-12-19',
      claimedAmountInr: 1000,
      incidentSummary: 'A second sample trip claim for rejection workflow verification.'
    }
  });
  assert.equal(rejectedClaim.status, 201);
  for (const documentType of ['Bus / Travel Ticket Confirmation', 'Emergency / Hospital Treatment Note', 'Bank Account Verification']) {
    const tripDoc = new FormData();
    tripDoc.append('documentType', documentType);
    tripDoc.append('document', new Blob([`${documentType}: sample test document`], { type: 'text/plain' }), 'trip-claim.txt');
    const upload = await api(`/api/claims/${rejectedClaim.data.claim.id}/documents`, {
      method: 'POST',
      token: customerToken,
      body: tripDoc
    });
    assert.equal(upload.status, 201);
  }
  const rejection = await api(`/api/admin/claims/${rejectedClaim.data.claim.id}/decision`, {
    method: 'PATCH',
    token: adminToken,
    body: { decision: 'rejected', note: 'Insurer requested a correction to the claim.' }
  });
  assert.equal(rejection.status, 200);
  assert.equal(rejection.data.claim.status, 'rejected');
});

test('Separate family and individual demo personas keep their coverage type', async () => {
  const family = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
  assert.equal(family.status, 200);
  assert.equal(family.data.user.coverageType, 'family');

  const individual = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'individual' } });
  assert.equal(individual.status, 200);
  assert.equal(individual.data.user.coverageType, 'individual');

  const registeredFamily = await api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Family Account QA',
      email: 'family.qa@test.local',
      phone: '+91 90000 00001',
      password: 'StrongPassword#2026',
      role: 'family'
    }
  });
  assert.equal(registeredFamily.status, 201);
  assert.equal(registeredFamily.data.user.role, 'customer');
  assert.equal(registeredFamily.data.user.coverageType, 'family');

  const registeredIndividual = await api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Individual Account QA',
      email: 'individual.qa@test.local',
      phone: '+91 90000 00002',
      password: 'StrongPassword#2026',
      role: 'individual'
    }
  });
  assert.equal(registeredIndividual.status, 201);
  assert.equal(registeredIndividual.data.user.role, 'customer');
  assert.equal(registeredIndividual.data.user.coverageType, 'individual');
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

  const loginAudit = await api('/api/admin/overview', { token: adminToken });
  assert.ok(loginAudit.data.auditLogs.some((entry) => (
    entry.action === 'USER_LOGGED_IN' && entry.actorEmail === 'ramesh@kirana.demo'
  )));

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

// ---------------------------------------------------------------------------
// Pitch-round changes: multi-frame AI scan, no sample fallback when live,
// Paytm sales cross-check, under-insurance rupee gap, verify-before-pay.
// ---------------------------------------------------------------------------
const { assessStockAgainstSales, buildShopCoverageComparison } = require('../server');

async function withFakeGemini(handler, fn) {
  const realFetch = global.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.OPENAI_API_KEY;
  global.fetch = async (url, opts) => {
    if (String(url).includes('generativelanguage.googleapis.com')) return handler(url, opts);
    return realFetch(url, opts);
  };
  try {
    await fn();
  } finally {
    global.fetch = realFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prevKey;
    if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
  }
}

const fakeFrame = `data:image/jpeg;base64,${Buffer.alloc(300, 7).toString('base64')}`;

test('Live AI: video frames are all sent in one call and parsed into a live stock list', async () => {
  let imagesSent = 0;
  await withFakeGemini(async (_url, opts) => {
    const body = JSON.parse(opts.body);
    imagesSent = body.contents[0].parts.filter((p) => p.inline_data).length;
    const json = { items: [{ name: 'Tea packets', category: 'Packaged Foods', qty: 40, unitPriceInr: 120, confidence: 0.82, seenInFrames: [1, 2] }, { name: 'Steel shelf', category: 'Fixtures', qty: 1, unitPriceInr: 9000, confidence: 0.5 }], notes: 'Two shelves visible.' };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
  }, async () => {
    const fd = new FormData();
    fd.append('media', new Blob([Buffer.from('fake-video')], { type: 'video/mp4' }), 'shop-walkthrough.mp4');
    for (let i = 0; i < 6; i++) fd.append('frames', fakeFrame);
    const res = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: fd });
    assert.equal(res.status, 200);
    assert.equal(imagesSent, 6);
    assert.equal(res.data.record.analysisMode, 'live_ai');
    assert.equal(res.data.framesAnalyzed, 6);
    assert.equal(res.data.record.totalValuationInr, 40 * 120 + 9000);
    assert.ok(res.data.record.items.some((it) => it.confidence < 0.6), 'low-confidence item is kept for highlighting');
    assert.ok(res.data.salesCheck && res.data.salesCheck.status);
  });
});

test('Live AI failure falls back to manual entry, never to sample data', async () => {
  await withFakeGemini(async () => new Response('quota exceeded', { status: 429 }), async () => {
    const fd = new FormData();
    fd.append('media', new Blob([Buffer.alloc(200, 1)], { type: 'image/jpeg' }), 'shelf.jpg');
    const res = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: fd });
    assert.equal(res.status, 200);
    assert.equal(res.data.record.analysisMode, 'manual_entry');
    assert.equal(res.data.record.items.length, 0);
    assert.ok(!JSON.stringify(res.data.record.items).includes('Rice and atta'));
  });
});

test('Paytm sales cross-check flags stock that does not fit the shop\'s sales', () => {
  const shop = { category: 'Kirana & General Store', monthlyVolumeInr: 460000 };
  assert.equal(assessStockAgainstSales(384200, shop).status, 'within');
  assert.equal(assessStockAgainstSales(5000000, shop).status, 'high');
  assert.equal(assessStockAgainstSales(5000000, shop).needsReview, true);
  assert.equal(assessStockAgainstSales(50000, shop).status, 'low');
  assert.equal(assessStockAgainstSales(100000, { category: 'x' }).status, 'no_data');
});

test('Coverage comparison shows the under-insurance gap in rupees', () => {
  const cmp = buildShopCoverageComparison(400000);
  assert.equal(cmp.exampleLossInr, 100000);
  assert.equal(cmp.fixedPlan.payoutOnExampleLossInr, 50000);
  assert.equal(cmp.aiSized.payoutOnExampleLossInr, 100000);
  assert.ok(cmp.premiumNote.toLowerCase().includes('insurer'));
});

test('AI-sized cover cannot be paid for until the merchant verifies the stock list', async () => {
  const scan = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: { sample: true } });
  const invId = scan.data.record.id;

  const blocked = await api('/api/payments/create-order', {
    method: 'POST', token: customerToken, body: { productId: 'prod_shop_ai', inventoryId: invId }
  });
  assert.equal(blocked.status, 400);

  const verified = await api(`/api/shop/inventory/${invId}`, {
    method: 'PUT', token: customerToken, body: { items: scan.data.record.items, isUserVerified: true }
  });
  assert.equal(verified.status, 200);
  assert.ok(verified.data.salesCheck);

  const allowed = await api('/api/payments/create-order', {
    method: 'POST', token: customerToken, body: { productId: 'prod_shop_ai', inventoryId: invId }
  });
  assert.equal(allowed.status, 201);
  assert.equal(allowed.data.order.amountInr, verified.data.comparison.aiSized.annualPremiumInr);
});

test('AI-sized cover is held for review when stock is far above Paytm sales', async () => {
  const scan = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: { sample: true } });
  const items = scan.data.record.items.map((it, i) => (i === 0 ? { ...it, qty: 40000 } : it));
  const saved = await api(`/api/shop/inventory/${scan.data.record.id}`, {
    method: 'PUT', token: customerToken, body: { items, isUserVerified: true }
  });
  assert.equal(saved.data.salesCheck.status, 'high');
  const order = await api('/api/payments/create-order', {
    method: 'POST', token: customerToken, body: { productId: 'prod_shop_ai', inventoryId: scan.data.record.id }
  });
  assert.equal(order.status, 400);
  assert.ok(order.data.error.includes('review'));
});

// ---------------------------------------------------------------------------
// Pitch round, part 2: claim re-scan, cover Q&A and server-side stock proof
// ---------------------------------------------------------------------------
async function buyAiSizedCover(token) {
  const scan = await api('/api/shop/analyze-media', { method: 'POST', token, body: { sample: true } });
  const inv = scan.data.record;
  await api(`/api/shop/inventory/${inv.id}`, { method: 'PUT', token, body: { items: inv.items, isUserVerified: true } });
  const order = await api('/api/payments/create-order', {
    method: 'POST', token, body: { productId: 'prod_shop_ai', inventoryId: inv.id, metadata: { sumInsuredInr: 9999999 } }
  });
  assert.equal(order.status, 201);
  const verify = await api('/api/payments/verify', { method: 'POST', token, body: { orderId: order.data.order.id } });
  assert.equal(verify.status, 200);
  return { inv, policy: verify.data.policy };
}

const fakePhoto = () => new Blob([Buffer.alloc(400, 9)], { type: 'image/jpeg' });

test('Shop policy stores a server-side stock proof and ignores a client sum insured', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const { inv, policy } = await buyAiSizedCover(merchant.data.token);
  assert.equal(policy.metadata.inventoryRecordId, inv.id);
  assert.ok(policy.coverageAmountInr < 9999999, 'client-sent sum insured is ignored');
  assert.equal(policy.coverageAmountInr, buildShopCoverageComparison(inv.totalValuationInr).aiSized.sumInsuredInr);
  assert.ok(policy.metadata.stockProofDate);

  // Another user cannot edit this merchant's stock list.
  const other = await api(`/api/shop/inventory/${inv.id}`, { method: 'PUT', token: customerToken, body: { items: inv.items } });
  assert.equal(other.status, 403);
});

test('AI claim re-scan drafts a loss list against the stock proof and flags unproven items', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const token = merchant.data.token;
  const { inv, policy } = await buyAiSizedCover(token);
  const claim = await api('/api/claims', {
    method: 'POST', token,
    body: { policyId: policy.id, incidentDate: '2026-12-19', incidentSummary: 'Short-circuit fire burnt the front shelves.', claimedAmountInr: 90000 }
  });
  assert.equal(claim.status, 201);
  const [first, second] = inv.items;

  let imagesSent = 0;
  await withFakeGemini(async (_url, opts) => {
    imagesSent = JSON.parse(opts.body).contents[0].parts.filter((p) => p.inline_data).length;
    const json = {
      incidentType: 'fire',
      items: [
        { baselineItemId: first.id, name: first.name, qtyDamaged: first.qty + 50, damageLevel: 'destroyed', confidence: 0.85, evidence: 'charred shelf' },
        { baselineItemId: second.id, name: second.name, qtyDamaged: 2, damageLevel: 'partial', confidence: 0.45, evidence: 'smoke' },
        { baselineItemId: null, name: 'Gold jewellery', qtyDamaged: 1, damageLevel: 'destroyed', unitPriceInr: 200000, confidence: 0.4, evidence: 'box' }
      ],
      notes: 'Front shelf burnt.'
    };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
  }, async () => {
    const fd = new FormData();
    fd.append('photos', fakePhoto(), 'fire1.jpg');
    fd.append('photos', fakePhoto(), 'fire2.jpg');
    const res = await api(`/api/claims/${claim.data.claim.id}/damage-scan`, { method: 'POST', token, body: fd });
    assert.equal(res.status, 201);
    const d = res.data.draft;
    assert.equal(imagesSent, 2);
    assert.equal(d.mode, 'live_ai');
    assert.equal(d.incidentType, 'fire');
    const l1 = d.lines.find((l) => l.baselineItemId === first.id);
    assert.equal(l1.qtyDamaged, first.qty, 'damage is capped at the stock proof');
    assert.ok(l1.flags.includes('more_than_baseline'));
    const l2 = d.lines.find((l) => l.baselineItemId === second.id);
    assert.ok(l2.flags.includes('low_confidence'));
    const gold = d.lines.find((l) => l.name === 'Gold jewellery');
    assert.ok(gold.flags.includes('not_in_baseline'));
    assert.equal(d.draftLossInr, l1.lossInr + l2.lossInr, 'unproven items are not counted');
    assert.equal(d.unbaselinedLossInr, 200000);
    assert.ok(res.data.claim.aiLossDraft);
  });
});

test('AI claim re-scan failure never shows sample damage; non-shop claims are refused', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const token = merchant.data.token;
  const { policy } = await buyAiSizedCover(token);
  const claim = await api('/api/claims', {
    method: 'POST', token,
    body: { policyId: policy.id, incidentDate: '2026-12-19', incidentSummary: 'Flood water entered the shop.', claimedAmountInr: 20000 }
  });
  await withFakeGemini(async () => new Response('down', { status: 503 }), async () => {
    const fd = new FormData();
    fd.append('photos', fakePhoto(), 'flood.jpg');
    const res = await api(`/api/claims/${claim.data.claim.id}/damage-scan`, { method: 'POST', token, body: fd });
    assert.equal(res.status, 201);
    assert.equal(res.data.draft.mode, 'manual_entry');
    assert.equal(res.data.draft.lines.length, 0);
  });

  const cust = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
  const famClaim = await api('/api/claims', {
    method: 'POST', token: cust.data.token,
    body: { policyId: 'pol_fam_lakshmi_01', incidentDate: '2026-12-19', incidentSummary: 'Hospital stay for fever.', claimedAmountInr: 3000 }
  });
  const fd = new FormData();
  fd.append('photos', fakePhoto(), 'x.jpg');
  const refused = await api(`/api/claims/${famClaim.data.claim.id}/damage-scan`, { method: 'POST', token: cust.data.token, body: fd });
  assert.equal(refused.status, 400);
});

test('Ask about this cover is grounded on the merchant\'s own cover, in Kannada', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  let promptSeen = '';
  await withFakeGemini(async (_url, opts) => {
    promptSeen = JSON.parse(opts.body).contents[0].parts[0].text;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"ಬಲವಂತದ ಪ್ರವೇಶವಿಲ್ಲದ ಕಳ್ಳತನ ಕವರ್ ಆಗುವುದಿಲ್ಲ.","flagWaitingPeriod":true,"grounded":true}' }] } }] }), { status: 200 });
  }, async () => {
    const res = await api('/api/assistant/chat', { method: 'POST', token: merchant.data.token, body: { question: 'ಏನು ಕವರ್ ಆಗುವುದಿಲ್ಲ?', lang: 'kn', context: 'shop_cover' } });
    assert.equal(res.status, 200);
    assert.equal(res.data.mode, 'live_ai');
    assert.ok(promptSeen.includes('Kannada'));
    assert.ok(promptSeen.includes('AI-sized cover on offer'));
    assert.ok(promptSeen.includes('Ramesh Kirana'));
  });
});

// ---------------------------------------------------------------------------
// Real AI inventory scan (Gemini Vision)
const { normalizeScanItems, mergeDuplicateItems } = require('../services/ai');

test('Gemini scan: several photos go in one request, key is in a header, real model name is stored', async () => {
  let calls = 0;
  let imagesSent = 0;
  let urlSeen = '';
  let keyHeader = '';
  let jsonMode = '';
  await withFakeGemini(async (url, opts) => {
    calls++;
    urlSeen = String(url);
    keyHeader = opts.headers['x-goog-api-key'];
    const body = JSON.parse(opts.body);
    jsonMode = body.generationConfig.responseMimeType;
    imagesSent = body.contents[0].parts.filter((p) => p.inline_data).length;
    const json = {
      items: [
        { name: 'Aashirvaad Atta 5kg', category: 'Grains & Staples', qty: 12, qtyLow: 10, qtyHigh: 15, qtyIsExact: false, unitPriceInr: 290, priceIsEstimate: true, confidence: 0.7, seenInFrames: [1, 2], uncertainty: 'back row hidden' },
        { name: 'aashirvaad  atta 5KG', category: 'Grains & Staples', qty: 9, confidence: 0.8, unitPriceInr: 290, seenInFrames: [3] },
        { name: 'Glass display counter', category: 'Fixtures', qty: 1, qtyIsExact: true, qtyLow: 1, qtyHigh: 1, unitPriceInr: 18000, confidence: 0.9 }
      ],
      notes: 'Three shelves visible.'
    };
    return new Response(JSON.stringify({ modelVersion: 'gemini-2.5-flash-001', candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
  }, async () => {
    const fd = new FormData();
    for (let i = 0; i < 3; i++) fd.append('media', new Blob([Buffer.alloc(400, i + 1)], { type: 'image/jpeg' }), `shelf-${i + 1}.jpg`);
    const res = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: fd });
    assert.equal(res.status, 200);
    assert.equal(calls, 1, 'one AI request for all photos');
    assert.equal(imagesSent, 3);
    assert.ok(!urlSeen.includes('key='), 'API key must not be in the URL');
    assert.equal(keyHeader, 'test-key');
    assert.equal(jsonMode, 'application/json');
    const rec = res.data.record;
    assert.equal(rec.analysisMode, 'live_ai');
    assert.equal(rec.aiModel, 'gemini-2.5-flash-001');
    assert.equal(rec.imagesAnalyzed, 3);
    assert.equal(rec.imageSource, 'photos');
    assert.equal(rec.items.length, 2, 'duplicate atta lines are merged');
    const atta = rec.items.find((it) => /atta/i.test(it.name));
    assert.equal(atta.qty, 12, 'merged count keeps the highest, never the sum');
    assert.equal(atta.qtyIsExact, false);
    assert.equal(atta.priceIsEstimate, true);
    assert.equal(atta.source, 'ai');
    assert.equal(rec.totalValuationInr, 12 * 290 + 18000);
  });
});

test('Gemini scan: lines without a count are dropped, missing price or confidence is never made up', () => {
  const items = normalizeScanItems([
    { name: 'Biscuits', category: 'Packaged Foods', qty: 30, confidence: 0.8 },
    { name: 'Mystery box', category: 'Other' },
    { name: '', qty: 5, unitPriceInr: 10 }
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].unitPriceInr, 0);
  assert.equal(items[0].priceMissing, true);
  const noConf = normalizeScanItems([{ name: 'Soap', qty: 10, unitPriceInr: 40 }])[0];
  assert.equal(noConf.confidenceReported, false);
  assert.ok(noConf.confidence < 0.6, 'unreported confidence is shown as low');
  assert.equal(mergeDuplicateItems([...noConf ? [noConf] : [], { ...noConf, id: 'x', qty: 4 }]).length, 1);
});

test('Gemini scan: an unreadable AI reply shows an error and manual entry, not sample stock', async () => {
  await withFakeGemini(async () => new Response(JSON.stringify({ modelVersion: 'gemini-2.5-flash', candidates: [{ content: { parts: [{ text: 'Sorry, I cannot help.' }] } }] }), { status: 200 }), async () => {
    const fd = new FormData();
    fd.append('media', new Blob([Buffer.alloc(400, 3)], { type: 'image/jpeg' }), 'shelf.jpg');
    const res = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: fd });
    assert.equal(res.status, 200);
    assert.equal(res.data.record.analysisMode, 'manual_entry');
    assert.equal(res.data.record.items.length, 0);
    assert.ok(res.data.aiError && res.data.record.aiError);
  });
});

test('Inventory edits are marked: AI rows become "edited", new rows are "manual", totals recalculate', async () => {
  let recId;
  let aiItems;
  await withFakeGemini(async () => new Response(JSON.stringify({ modelVersion: 'gemini-2.5-flash', candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [{ name: 'Oil tins', category: 'Edible Oils', qty: 10, unitPriceInr: 1800, confidence: 0.8 }, { name: 'Rice sacks', category: 'Grains & Staples', qty: 5, unitPriceInr: 1500, confidence: 0.75 }] }) }] } }] }), { status: 200 }), async () => {
    const fd = new FormData();
    fd.append('media', new Blob([Buffer.alloc(400, 4)], { type: 'image/jpeg' }), 'shelf.jpg');
    const res = await api('/api/shop/analyze-media', { method: 'POST', token: customerToken, body: fd });
    recId = res.data.record.id;
    aiItems = res.data.record.items;
  });
  const edited = await api(`/api/shop/inventory/${recId}`, {
    method: 'PUT',
    token: customerToken,
    body: {
      items: [
        { ...aiItems[0], qty: 8, source: 'ai', confidence: 1 },
        { ...aiItems[1] },
        { id: 'itm_manual_x', name: 'Steel rack', category: 'Fixtures', qty: 2, unitPriceInr: 4000, source: 'ai', confidence: 0.99 }
      ],
      isUserVerified: true
    }
  });
  assert.equal(edited.status, 200);
  const [oil, rice, rack] = edited.data.record.items;
  assert.equal(oil.source, 'edited');
  assert.equal(oil.aiOriginal.qty, 10);
  assert.equal(oil.confidence, 0.8, 'AI confidence comes from the stored scan, not the browser');
  assert.equal(rice.source, 'ai');
  assert.equal(rack.source, 'manual', 'browser cannot claim a new row came from the AI');
  assert.equal(edited.data.record.totalValuationInr, 8 * 1800 + 5 * 1500 + 2 * 4000);
});

test('Manual stock list can be created when no scan exists', async () => {
  const res = await api('/api/shop/inventory', {
    method: 'POST',
    token: customerToken,
    body: { items: [{ name: 'Sugar bags', category: 'Grains & Staples', qty: 20, unitPriceInr: 45 }], aiError: 'Network error' }
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.record.analysisMode, 'manual_entry');
  assert.equal(res.data.record.items[0].source, 'manual');
  assert.equal(res.data.record.totalValuationInr, 900);
});

// ---------------------------------------------------------------------------
// Paytm sales verification + AI-sized cover maths
const { getShopPricingConfig } = require('../server');

test('Sales check: stock-days band and the two merchant-facing statuses', () => {
  const shop = { category: 'Kirana & General Store', monthlyVolumeInr: 460000 };
  const ok = assessStockAgainstSales(384200, shop);
  assert.equal(ok.statusLabel, 'Within expected range');
  assert.equal(ok.dailySalesInr, Math.round(460000 / 30));
  assert.equal(ok.stockDays, Math.round(384200 / Math.round(460000 / 30)));
  assert.equal(ok.bandDaysLow, 12);
  assert.equal(ok.bandDaysHigh, 60);
  assert.equal(ok.expectedLowInr, 184000);
  assert.equal(ok.expectedHighInr, 920000);
  assert.ok(ok.message.includes(`${ok.stockDays} days`));
  const high = assessStockAgainstSales(1000000, shop);
  assert.equal(high.statusLabel, 'Needs manual review');
  assert.equal(high.needsReview, true, 'above the band blocks payment');
  const low = assessStockAgainstSales(50000, shop);
  assert.equal(low.statusLabel, 'Needs manual review');
  assert.equal(low.needsReview, false, 'below the band is flagged but can still be bought');
  const pharmacy = assessStockAgainstSales(300000, { category: 'Pharmacy', monthlyVolumeInr: 300000 });
  assert.equal(pharmacy.bandDaysLow, 15);
  assert.equal(pharmacy.bandDaysHigh, 75);
});

test('Cover maths: fixed plan and AI rate come from the seeded products, not constants', () => {
  const cfg = getShopPricingConfig();
  assert.equal(cfg.fixedSum, 200000);
  assert.equal(cfg.fixedPremium, 999);
  assert.ok(Math.abs(cfg.rate - 1480 / 400000) < 1e-9);

  const cmp = buildShopCoverageComparison(384200);
  assert.equal(cmp.estimatedStockValueInr, 384200);
  assert.equal(cmp.recommendedCoverInr, 400000, 'rounded up to the next ₹50,000');
  assert.equal(cmp.fixedCoverInr, 200000);
  assert.equal(cmp.aiSized.annualPremiumInr, Math.round(400000 * cfg.rate));
  assert.equal(cmp.aiSized.dailyCostInr, Number((cmp.aiSized.annualPremiumInr / 365).toFixed(1)));
  assert.equal(cmp.fixedPlan.dailyCostInr, Number((999 / 365).toFixed(1)));
  assert.equal(cmp.underInsured, true);
  assert.equal(cmp.underInsuredGapInr, 184200);
  assert.ok(cmp.underInsuranceWarning.includes('₹1,84,200'));
  // Proportional payout on a ₹1,00,000 loss: fixed pays 2,00,000 / 3,84,200 of it.
  assert.equal(cmp.fixedPlan.payoutOnExampleLossInr, Math.round(100000 * (200000 / 384200)));
  assert.equal(cmp.aiSized.payoutOnExampleLossInr, 100000);
  assert.match(cmp.premiumNote, /indicative/i);
  assert.match(cmp.premiumNote, /insurer approval/i);
  assert.match(cmp.exampleNote, /illustrative/i);
  assert.match(cmp.exampleNote, /not guaranteed/i);

  const small = buildShopCoverageComparison(56000);
  assert.equal(small.recommendedCoverInr, 100000, 'minimum cover');
  assert.equal(small.aiSized.annualPremiumInr, 999, 'minimum premium is the fixed plan premium');
  assert.equal(small.underInsured, false);
  assert.equal(small.underInsuranceWarning, null);
  assert.equal(small.recommendedPlan, 'fixed');
  assert.equal(small.exampleLossInr, 56000, 'example loss cannot exceed estimated stock');
  assert.equal(small.fixedPlan.payoutOnExampleLossInr, 56000);
  assert.equal(small.aiSized.payoutOnExampleLossInr, 56000);
  assert.equal(small.fixedPlan.extraCoverAboveStockInr, 144000);
  assert.equal(small.aiSized.extraCoverAboveStockInr, 44000);

  const equalPlans = buildShopCoverageComparison(180000);
  assert.equal(equalPlans.recommendedPlan, 'tie');
});

test('Live quote endpoint re-prices an edited stock value without saving anything', async () => {
  const before = (await api('/api/shop/overview', { token: customerToken })).data.latestInventory;
  const res = await api('/api/shop/quote', { method: 'POST', token: customerToken, body: { totalValuationInr: 520000 } });
  assert.equal(res.status, 200);
  assert.equal(res.data.comparison.recommendedCoverInr, 550000);
  assert.equal(res.data.comparison.estimatedStockValueInr, 520000);
  assert.ok(res.data.salesCheck.statusLabel);
  const after = (await api('/api/shop/overview', { token: customerToken })).data.latestInventory;
  assert.deepEqual(after, before);
});

test('Payment verify: one policy per order, and only the order owner can verify it', async () => {
  const order = await api('/api/payments/create-order', { method: 'POST', token: customerToken, body: { productId: 'prod_shop_fixed' } });
  assert.equal(order.status, 201);
  const first = await api('/api/payments/verify', { method: 'POST', token: customerToken, body: { orderId: order.data.order.id } });
  assert.equal(first.status, 200);
  const again = await api('/api/payments/verify', { method: 'POST', token: customerToken, body: { orderId: order.data.order.id } });
  assert.equal(again.status, 409, 'verifying twice must not issue a second policy');
  const other = await api('/api/payments/create-order', { method: 'POST', token: customerToken, body: { productId: 'prod_shop_fixed' } });
  const login = await api('/api/auth/login', { method: 'POST', body: { identifier: 'ramesh@kirana.demo', password: 'RakshaDemo@2026' } });
  const stranger = await api('/api/payments/verify', { method: 'POST', token: login.data.token, body: { orderId: other.data.order.id } });
  assert.equal(stranger.status, 403);
});

test('Shop claim: AI reports verified, visible remaining and affected qty; merchant edits and saves; nothing is auto-approved', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const token = merchant.data.token;
  const { policy } = await buyAiSizedCover(token);
  const claim = await api('/api/claims', {
    method: 'POST', token,
    body: { policyId: policy.id, incidentDate: '2026-12-19', incidentSummary: 'Flood water entered the shop at night.', claimedAmountInr: 50000 }
  });
  const baseline = (await api('/api/shop/overview', { token })).data.latestInventory;
  const [first, second] = baseline.items;
  await withFakeGemini(async () => {
    const json = {
      incidentType: 'flood',
      items: [
        { baselineItemId: first.id, name: first.name, observation: 'damaged', qtyVisibleRemaining: 2, qtyDamaged: 3, damageLevel: 'heavy', confidence: 0.82, evidence: 'water line on sacks' },
        { baselineItemId: second.id, name: second.name, observation: 'unclear', qtyVisibleRemaining: null, qtyDamaged: 1, damageLevel: 'partial', evidence: 'shelf in shadow' }
      ]
    };
    return new Response(JSON.stringify({ modelVersion: 'gemini-2.5-flash-002', candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
  }, async () => {
    const fd = new FormData();
    fd.append('photos', fakePhoto(), 'flood.jpg');
    const res = await api(`/api/claims/${claim.data.claim.id}/damage-scan`, { method: 'POST', token, body: fd });
    assert.equal(res.status, 201);
    const d = res.data.draft;
    assert.equal(d.model, 'gemini-2.5-flash-002');
    const l1 = d.lines.find((l) => l.baselineItemId === first.id);
    assert.equal(l1.qtyBefore, first.qty);
    assert.equal(l1.qtyVisibleRemaining, Math.min(2, first.qty));
    assert.equal(l1.qtyDamaged, Math.min(3, first.qty));
    const l2 = d.lines.find((l) => l.baselineItemId === second.id);
    assert.equal(l2.qtyVisibleRemaining, null, 'unknown remaining is left blank, not guessed');
    assert.ok(l2.flags.includes('unclear_observation'));
    assert.ok(l2.flags.includes('low_confidence'), 'missing confidence counts as low');
    assert.equal(l2.needsHumanReview, true);
    assert.ok(!['approved', 'rejected', 'settled'].includes(res.data.claim.status));

    const saved = await api(`/api/claims/${claim.data.claim.id}/draft`, {
      method: 'PUT', token,
      body: { lines: [
        { id: l1.id, include: true, qtyDamaged: 1, damageLevel: 'destroyed', qtyVisibleRemaining: 4 },
        { id: l2.id, include: false },
        { id: 'loss_fake', include: true, qtyDamaged: 999, damageLevel: 'destroyed' }
      ] }
    });
    assert.equal(saved.status, 200);
    const md = saved.data.claim.merchantDraft;
    assert.equal(md.lines.length, 1, 'removed and unknown lines are dropped');
    assert.equal(md.removedCount, 1);
    assert.equal(md.lines[0].editedByMerchant, true);
    assert.equal(md.lines[0].lossInr, Number(first.unitPriceInr) * 1, 'price comes from the stock proof');
    assert.equal(md.draftLossInr, md.lines[0].lossInr);
    assert.equal(md.decision, 'pending_insurer');
    assert.ok(!['approved', 'rejected', 'settled'].includes(saved.data.claim.status));

    const dash = await api('/api/dashboard', { token });
    assert.equal(dash.data.shopInsight.latestClaim.claimNumber, claim.data.claim.claimNumber);
    assert.equal(dash.data.shopInsight.latestClaim.draftConfirmed, true);

    const other = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
    const denied = await api(`/api/claims/${claim.data.claim.id}/draft`, { method: 'PUT', token: other.data.token, body: { lines: [] } });
    assert.equal(denied.status, 403);
  });
});

// ---------------------------------------------------------------------------
// Next-round features
const { summarizeSales, buildRescanReminder, suggestFamilyCover, buildClaimRiskSignals } = require('../server');

test('Soundbox sales history: 90 days, last 30 match the profile, trend widens the upper band', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const res = await api('/api/shop/sales-history', { token: merchant.data.token });
  assert.equal(res.status, 200);
  const s = res.data.sales;
  assert.equal(s.days, 90);
  assert.equal(s.series.length, 90);
  assert.equal(s.last30Inr, 460000);
  assert.ok(s.prev30Inr > 0 && s.trendPct > 0);
  const shop = { category: 'Kirana & General Store', monthlyVolumeInr: 460000 };
  const flat = assessStockAgainstSales(900000, shop);
  const withTrend = assessStockAgainstSales(900000, shop, { last30Inr: 460000, trendPct: 20, fromDate: 'a', toDate: 'b' });
  assert.equal(withTrend.expectedHighInr, Math.round(460000 * 2 * 1.2));
  assert.ok(withTrend.expectedHighInr > flat.expectedHighInr);
  assert.equal(assessStockAgainstSales(1, shop, { last30Inr: 460000, trendPct: -30 }).expectedHighInr, 920000, 'falling sales do not lower the bound');
  assert.equal(typeof summarizeSales, 'function');
});

test('Soundbox daily plan: pays the first day now, policy keeps the annual premium', async () => {
  const merchant = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'merchant' } });
  const token = merchant.data.token;
  const order = await api('/api/payments/create-order', { method: 'POST', token, body: { productId: 'prod_shop_fixed', paymentPlan: 'soundbox_daily' } });
  assert.equal(order.status, 201);
  assert.equal(order.data.order.metadata.paymentPlan, 'soundbox_daily');
  assert.equal(order.data.order.metadata.annualPremiumInr, 999);
  assert.equal(order.data.order.metadata.dailyDeductionInr, Math.ceil(999 / 365 * 100) / 100);
  assert.equal(order.data.order.amountInr, Math.ceil(999 / 365));
  const v = await api('/api/payments/verify', { method: 'POST', token, body: { orderId: order.data.order.id } });
  assert.equal(v.status, 200);
  assert.equal(v.data.policy.premiumAmountInr, 999);
  assert.equal(v.data.policy.metadata.paymentPlan, 'soundbox_daily');
  // Not offered for non-shop products.
  const fam = await api('/api/payments/create-order', { method: 'POST', token, body: { productId: 'prod_family_hosp', paymentPlan: 'soundbox_daily' } });
  assert.equal(fam.data.order.metadata.paymentPlan, 'annual');
});

test('Re-scan reminder: due after 30 days or when verified stock is above the cover', () => {
  const old = new Date(Date.now() - 40 * 86400000).toISOString();
  const r1 = buildRescanReminder({ updatedAt: old, totalValuationInr: 300000, isUserVerified: true }, { coverageAmountInr: 400000 }, { trendPct: 2 });
  assert.equal(r1.due, true);
  assert.equal(r1.ageDays, 40);
  const fresh = new Date().toISOString();
  const r2 = buildRescanReminder({ updatedAt: fresh, totalValuationInr: 520000, isUserVerified: true }, { coverageAmountInr: 400000 }, { trendPct: 12 });
  assert.equal(r2.due, true);
  assert.equal(r2.coverGapInr, 120000);
  assert.ok(r2.reasons.some((x) => x.includes('12%')));
  const r3 = buildRescanReminder({ updatedAt: fresh, totalValuationInr: 300000, isUserVerified: true }, { coverageAmountInr: 400000 }, { trendPct: 0 });
  assert.equal(r3.due, false);
});

test('Policy explainer: AI points must quote the document, invented points are removed', async () => {
  const policyText = 'Hospital Cash Benefit: the insurer pays Rs 1000 per day of hospitalisation up to 30 days in a policy year.\nExclusions: outpatient treatment without admission is not covered.\nPre-existing diseases are covered after a waiting period of 24 months.\nClaims must be intimated within 7 days of discharge with the discharge summary.';
  await withFakeGemini(async () => {
    const json = {
      oneLine: 'Pays a fixed amount for each day in hospital.',
      covered: [
        { point: 'You get ₹1,000 a day in hospital.', quote: 'pays Rs 1000 per day of hospitalisation up to 30 days' },
        { point: 'Dental is covered.', quote: 'dental treatment is fully covered' }
      ],
      notCovered: [{ point: 'Doctor visits without admission are not covered.', quote: 'outpatient treatment without admission is not covered' }],
      waitingPeriods: [{ point: 'Old illnesses after 2 years.', quote: 'covered after a waiting period of 24 months' }],
      watchOut: [], claimSteps: [], notStated: ['Room rent limits']
    };
    return new Response(JSON.stringify({ modelVersion: 'gemini-3.5-flash-lite', candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
  }, async () => {
    const fd = new FormData();
    fd.append('policyPdf', new Blob([policyText], { type: 'text/plain' }), 'policy.txt');
    fd.append('lang', 'en');
    const res = await api('/api/family/analyze-policy-pdf', { method: 'POST', token: customerToken, body: fd });
    assert.equal(res.status, 200);
    const x = res.data.explainer;
    assert.equal(x.mode, 'live_ai');
    assert.equal(x.model, 'gemini-3.5-flash-lite');
    assert.equal(x.covered.length, 1, 'the dental point has no matching quote and is dropped');
    assert.equal(x.droppedUnverified, 1);
    assert.equal(x.notCovered.length, 1);
    assert.deepEqual(x.notStated, ['Room rent limits']);
  });
  // Without a key: no AI text is shown, only the rule-based clause finder.
  const fd = new FormData();
  fd.append('policyPdf', new Blob([policyText], { type: 'text/plain' }), 'policy.txt');
  const res = await api('/api/family/analyze-policy-pdf', { method: 'POST', token: customerToken, body: fd });
  assert.equal(res.data.explainer.mode, 'not_available');
});

test('Family profile: add and remove members; age-based rule suggestions', async () => {
  const login = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
  const token = login.data.token;
  const a = await api('/api/family/members', { method: 'POST', token, body: { name: 'Lakshmi', relation: 'self', age: 34, earns: true } });
  assert.equal(a.status, 201);
  await api('/api/family/members', { method: 'POST', token, body: { name: 'Amma', relation: 'parent', age: 66 } });
  const c = await api('/api/family/members', { method: 'POST', token, body: { name: 'Anu', relation: 'child', age: 7 } });
  assert.equal(c.data.members.length, 3);
  const titles = c.data.suggestions.map((s) => s.title).join(' | ');
  assert.match(titles, /Amma/);
  assert.match(titles, /Anu/);
  assert.match(titles, /Lakshmi/);
  assert.ok(c.data.suggestions.find((s) => /Amma/.test(s.title)).warning, 'senior suggestion warns about waiting periods');
  const bad = await api('/api/family/members', { method: 'POST', token, body: { name: 'X', age: 'abc' } });
  assert.equal(bad.status, 400);
  const del = await api(`/api/family/members/${c.data.member.id}`, { method: 'DELETE', token });
  assert.equal(del.data.members.length, 2);
  assert.equal(suggestFamilyCover([]).length, 0);
});

test('Smart nudges: a phone purchase suggests gadget cover; medical payments never get a nudge', async () => {
  const login = await api('/api/auth/demo-switch', { method: 'POST', body: { role: 'customer' } });
  const token = login.data.token;
  await api('/api/moment/preferences', { method: 'PUT', token, body: { resetCooldown: true, maxOffersPerWeek: 5 } });
  const tx = await api('/api/moment/evaluate', { method: 'POST', token, body: { merchantOrTitle: 'iPhone at Reliance Digital', amountInr: 52000, category: 'electronics' } });
  assert.equal(tx.data.evaluation?.suggestedProductId || tx.data.recommendation?.suggestedProductId, 'prod_moment_gadget');
  await api('/api/moment/evaluate', { method: 'POST', token, body: { merchantOrTitle: 'Payment to City Hospital', amountInr: 30000 } });
  const res = await api('/api/moment/nudges', { token });
  assert.equal(res.status, 200);
  assert.ok(res.data.nudges.length >= 1);
  assert.ok(res.data.nudges.every((n) => n.productId !== null && !/hospital/i.test(n.paidTo)));
  assert.ok(res.data.nudges.some((n) => n.productId === 'prod_moment_gadget'));
});

test('Claim risk signals: early claim, claim far above the photo draft and a reused photo are flagged, never decided', () => {
  const policy = { issuedAt: new Date(Date.now() - 3 * 86400000).toISOString(), coverageAmountInr: 400000 };
  const claim = { id: 'c_new', claimNumber: 'CLM-X', incidentDate: new Date().toISOString().slice(0, 10), claimedAmountInr: 90000, aiLossDraft: { photoFingerprint: 'zzz-unique', baselineFingerprint: 'abc' } };
  const r = buildClaimRiskSignals(claim, policy, { draftLossInr: 20000, lines: [{ flags: [] }], unbaselinedLossInr: 0 });
  const codes = r.signals.map((s) => s.code);
  assert.ok(codes.includes('early_claim'));
  assert.ok(codes.includes('claim_above_draft'));
  assert.equal(r.level, 'medium');
  assert.match(r.note, /not a decision/i);
  const same = buildClaimRiskSignals({ ...claim, aiLossDraft: { photoFingerprint: 'abc', baselineFingerprint: 'abc' } }, policy, { draftLossInr: 20000, lines: [], unbaselinedLossInr: 0 });
  assert.ok(same.signals.some((s) => s.code === 'same_as_stock_photo'));
  assert.equal(same.level, 'high');
  const clean = buildClaimRiskSignals({ ...claim, claimedAmountInr: 20000, incidentDate: '2099-01-01', aiLossDraft: { photoFingerprint: 'q1', baselineFingerprint: 'q2' } }, policy, { draftLossInr: 20000, lines: [{ flags: [] }], unbaselinedLossInr: 0 });
  assert.equal(clean.level, 'low');
});
