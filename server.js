require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const pdfParse = require('pdf-parse');

const { RakshaDatabase } = require('./services/db');
const {
  USING_EPHEMERAL_SECRET,
  hashPassword,
  verifyPassword,
  signToken,
  cleanString,
  clampNumber,
  isValidEmail,
  sanitizeFilename,
  sha256Short,
  attachUser,
  requireAuth,
  requireRole
} = require('./services/security');
const {
  getAiStatus,
  analyzeShopMedia,
  answerFamilyQuestion,
  analyzePolicyPdfText,
  extractClaimDocument,
  assessShopDamage,
  DAMAGE_LEVELS,
  explainPolicyText
} = require('./services/ai');
const {
  getPaymentGatewayStatus,
  createGatewayOrder,
  verifyGatewaySignature,
  simulatePartnerIssuanceVerification
} = require('./services/payments');

const app = express();
const db = new RakshaDatabase();
const PORT = Number(process.env.PORT) || 3000;

// Security headers (CSP allows self scripts + Razorpay checkout + Google Fonts)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://cdn.razorpay.com'],
      mediaSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
      // Razorpay TEST MODE checkout opens in an iframe from these hosts.
      frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com']
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false
}));
app.use(attachUser(db));

// File upload configurations with strict MIME validation
const uploadMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^(image|video)\//.test(file.mimetype);
    cb(ok ? null : new Error('Only image or video files are allowed.'), ok);
  }
});

const uploadPdfOrDoc = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' || /^image\//.test(file.mimetype) || file.mimetype === 'text/plain';
    cb(ok ? null : new Error('Only PDF, PNG/JPG images, or TXT files are allowed.'), ok);
  }
});

function safeUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

function getEffectiveUser(req) {
  return req.user || db.getUserById('usr_customer_lakshmi') || db.getUsers()[0];
}

// ==========================================
// 1. HEALTH & SYSTEM STATUS
// ==========================================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'paytm-raksha-api',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/config/status', (_req, res) => {
  res.json({
    ai: getAiStatus(),
    database: {
      provider: db.isSupabaseConfigured() ? 'supabase' : 'local_json_store',
      live: db.isSupabaseConfigured(),
      label: db.isSupabaseConfigured() ? 'Supabase Connected' : 'Local Demo Store (data/store.json)'
    },
    payments: getPaymentGatewayStatus(),
    security: {
      ephemeralSessionSecret: USING_EPHEMERAL_SECRET,
      dpdpNotice: 'Consent timestamps and audit logs are recorded. Regulatory compliance is illustrative for prototype demo only.'
    }
  });
});

// ==========================================
// 2. AUTHENTICATION & DEMO ROLE SWITCHING
// ==========================================
app.post('/api/auth/register', (req, res) => {
  const email = cleanString(req.body.email, 120).toLowerCase();
  const fullName = cleanString(req.body.fullName, 100);
  const phone = cleanString(req.body.phone, 20);
  const password = String(req.body.password || '');
  const role = ['merchant', 'family', 'individual'].includes(req.body.role)
    ? (req.body.role === 'merchant' ? 'merchant' : 'customer')
    : (['customer', 'merchant'].includes(req.body.role) ? req.body.role : 'customer');
  const coverageType = role === 'customer'
    ? (['individual'].includes(req.body.role) || ['individual'].includes(req.body.coverageType) ? 'individual'
      : 'family')
    : null;
  const preferredLang = ['en', 'hi', 'kn'].includes(req.body.preferredLang) ? req.body.preferredLang : 'en';

  if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
  if (fullName.length < 2) return res.status(400).json({ error: 'Full name is required.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (db.getUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists.' });

  const user = db.createUser({
    email,
    passwordHash: hashPassword(password),
    fullName,
    phone,
    role,
    ...(coverageType ? { coverageType } : {}),
    preferredLang
  });

  if (role === 'merchant') {
    db.state.shopProfiles.push({
      id: db.uid('shop'),
      userId: user.id,
      shopName: cleanString(req.body.shopName, 100) || `${fullName}'s Store`,
      category: 'Kirana & General Store',
      city: cleanString(req.body.city, 60) || 'Bengaluru',
      monthlyVolumeInr: 250000,
      todaysCollectionInr: 9400,
      todaysPaymentsCount: 64,
      pospCertificateId: `POSP-PTM-2026-${Math.floor(10000 + Math.random() * 89999)}`,
      pospVerified: false,
      pospValidUntil: '2028-03-31'
    });
    db.save();
  }

  db.recordAudit({
    actorUserId: user.id,
    action: 'USER_REGISTERED',
    resourceType: 'user',
    resourceId: user.id,
    details: { role }
  });

  const token = signToken({ userId: user.id, role: user.role });
  res.cookie('raksha_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 86400000 });
  return res.status(201).json({ token, user: safeUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const identifier = cleanString(req.body.identifier || req.body.email, 120);
  const password = String(req.body.password || '');
  const user = db.getUserByIdentifier(identifier);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    db.recordAudit({
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'auth',
      severity: 'warning',
      details: { identifier }
    });
    return res.status(401).json({ error: 'Invalid mobile/email or password.' });
  }
  if (!user.isActive) {
    return res.status(403).json({ error: 'Account is deactivated. Contact compliance admin.' });
  }

  const token = signToken({ userId: user.id, role: user.role });
  db.recordAudit({
    actorUserId: user.id,
    action: 'USER_LOGGED_IN',
    resourceType: 'auth',
    resourceId: user.id,
    details: { role: user.role }
  });
  res.cookie('raksha_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 86400000 });
  return res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/demo-switch', (req, res) => {
  const role = cleanString(req.body.role, 20);
  const demoMap = {
    customer: 'usr_customer_lakshmi',
    individual: 'usr_individual_arjun',
    merchant: 'usr_merchant_ramesh',
    admin: 'usr_admin_raksha'
  };
  const targetId = demoMap[role];
  if (!targetId) return res.status(400).json({ error: 'Invalid demo persona role.' });
  const user = db.getUserById(targetId);
  if (!user) return res.status(404).json({ error: 'Demo user not found.' });

  const token = signToken({ userId: user.id, role: user.role });
  db.recordAudit({
    actorUserId: user.id,
    action: 'DEMO_PERSONA_SWITCHED',
    resourceType: 'auth',
    resourceId: user.id,
    details: { role: user.role }
  });
  res.cookie('raksha_token', token, { httpOnly: true, sameSite: 'lax', maxAge: 86400000 });
  return res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('raksha_token');
  if (req.user) {
    db.recordAudit({ actorUserId: req.user.id, action: 'USER_LOGGED_OUT', resourceType: 'auth', resourceId: req.user.id });
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  if (!req.user) {
    return res.json({ authenticated: false, user: null, demoGuest: false });
  }
  return res.json({ authenticated: true, user: safeUser(req.user), demoGuest: false });
});

// ==========================================
// 3. DASHBOARD OVERVIEW
// ==========================================
app.get('/api/dashboard', (req, res) => {
  const user = getEffectiveUser(req);
  const policies = db.getPoliciesForUser(user);
  const activePolicies = policies.filter((p) => p.status === 'active');
  const claims = db.getClaimsForUser(user);
  const transactions = db.getTransactionsForUser(user.role === 'admin' ? null : user.id).slice(0, 6);
  const recommendations = db.getRecommendationsForUser(user.role === 'admin' ? null : user.id);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];

  const totalCoverageInr = activePolicies.reduce((s, p) => s + Number(p.coverageAmountInr || 0), 0);
  const annualPremiumInr = activePolicies.reduce((s, p) => s + Number(p.premiumAmountInr || 0), 0);

  res.json({
    user: safeUser(user),
    summary: {
      activePoliciesCount: activePolicies.length,
      totalPoliciesCount: policies.length,
      totalCoverageInr,
      annualPremiumInr,
      openClaimsCount: claims.filter((c) => !['settled', 'rejected'].includes(c.status)).length,
      offersEvaluated: recommendations.length,
      offersSuppressed: recommendations.filter((r) => r.decision === 'suppressed').length
    },
    products: db.getProducts(),
    activePolicies,
    recentTransactions: transactions,
    claims,
    shop,
    shopInsight: buildShopInsight(user, shop, activePolicies)
  });
});

// Monthly re-scan reminder: stock changes through the year, so the cover
// should too. Uses the stock list's age, the sales trend and the gap between
// the latest verified stock and the policy's sum insured. No fixed dates.
const RESCAN_EVERY_DAYS = 30;
function buildRescanReminder(inv, shopPolicy, sales) {
  if (!inv) return null;
  const proofDate = inv.updatedAt || inv.createdAt;
  const ageDays = Math.floor((Date.now() - new Date(proofDate).getTime()) / 86400000);
  const dueInDays = RESCAN_EVERY_DAYS - ageDays;
  const reasons = [];
  if (dueInDays <= 0) reasons.push(`Your stock list is ${ageDays} days old.`);
  if (sales && sales.trendPct >= 10) reasons.push(`Paytm sales are up ${sales.trendPct}% on last month, so stock may have grown.`);
  let coverGapInr = 0;
  if (shopPolicy && inv.isUserVerified) {
    coverGapInr = Math.max(0, Number(inv.totalValuationInr || 0) - Number(shopPolicy.coverageAmountInr || 0));
    if (coverGapInr > 0) reasons.push(`Your latest verified stock is ₹${coverGapInr.toLocaleString('en-IN')} above your ₹${Number(shopPolicy.coverageAmountInr).toLocaleString('en-IN')} cover.`);
  }
  return {
    stockProofDate: proofDate,
    ageDays,
    nextRescanDate: new Date(new Date(proofDate).getTime() + RESCAN_EVERY_DAYS * 86400000).toISOString().slice(0, 10),
    due: dueInDays <= 0 || coverGapInr > 0,
    dueInDays,
    coverGapInr,
    reasons
  };
}

// Merchant summary for the home screen: insurance status, latest stock value
// and the recommended cover, all computed from stored data.
function buildShopInsight(user, shop, activePolicies) {
  if (!shop || shop.userId !== user.id) return null;
  const inv = db.getLatestInventory(user.id);
  const value = inv?.totalValuationInr || 0;
  const shopPolicy = activePolicies.find((p) => p.track === 'shop') || null;
  const cmp = inv ? buildShopCoverageComparison(value) : null;
  return {
    merchantName: user.fullName,
    shopName: shop.shopName,
    monthlyVolumeInr: shop.monthlyVolumeInr,
    insured: Boolean(shopPolicy),
    policyNumber: shopPolicy?.policyNumber || null,
    coverageAmountInr: shopPolicy?.coverageAmountInr || 0,
    estimatedStockValueInr: inv ? value : null,
    stockVerified: Boolean(inv?.isUserVerified),
    stockScannedAt: inv?.updatedAt || inv?.createdAt || null,
    stockMode: inv?.analysisMode || null,
    recommendedCoverInr: cmp ? cmp.recommendedCoverInr : null,
    salesStatus: inv ? salesCheckFor(value, shop).statusLabel : null,
    sales: summarizeSales(shop),
    rescan: buildRescanReminder(inv, shopPolicy, summarizeSales(shop)),
    latestClaim: (() => {
      const c = db.getClaimsForUser(user).find((cl) => shopPolicy ? cl.policyId === shopPolicy.id : true);
      if (!c) return null;
      const d = c.merchantDraft || c.aiLossDraft || null;
      return { id: c.id, claimNumber: c.claimNumber, status: c.status, draftLossInr: d ? d.draftLossInr : null, draftConfirmed: Boolean(c.merchantDraft) };
    })()
  };
}

// ==========================================
// 4. MODULE 1: AI SHOP INSURANCE
// ==========================================
app.get('/api/shop/overview', (req, res) => {
  const user = getEffectiveUser(req);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  const latestInventory = db.getLatestInventory(shop.userId);
  const products = db.getProducts('shop');
  const valuation = latestInventory?.totalValuationInr || 0;
  res.json({
    shop,
    latestInventory,
    products,
    aiStatus: getAiStatus(),
    sales: summarizeSales(shop),
    salesCheck: latestInventory ? salesCheckFor(valuation, shop) : null,
    comparison: buildShopCoverageComparison(valuation)
  });
});

app.post('/api/shop/analyze-media', uploadMedia.array('media', 8), async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const shop = db.getShopByUserId(user.id) || db.getShops()[0];
    const isSample = req.body?.sample === 'true' || req.body?.sample === true;
    const previewFrameBase64 = cleanString(req.body?.previewFrameBase64 || '', 2_500_000);
    // Up to 8 video frames extracted in the browser, sent as repeated "frames" fields.
    const rawFrames = req.body?.frames;
    const frames = (Array.isArray(rawFrames) ? rawFrames : (rawFrames ? [rawFrames] : []))
      .slice(0, 8)
      .map((f) => cleanString(f, 1_000_000))
      .filter(Boolean);

    const files = Array.isArray(req.files) ? req.files : [];
    const videoFile = files.find((f) => f.mimetype.startsWith('video/')) || null;
    const photoFiles = videoFile ? [] : files.filter((f) => f.mimetype.startsWith('image/'));
    const primary = videoFile || photoFiles[0] || null;

    if (!isSample && !primary) {
      return res.status(400).json({ error: 'Please upload a shop video or up to 8 shop photos.' });
    }

    const fileBuffer = primary ? primary.buffer : Buffer.from('sample-shop-walkthrough-v2');
    const mimeType = primary ? primary.mimetype : 'video/mp4';
    const filename = primary
      ? (photoFiles.length > 1 ? `${photoFiles.length} photos (${sanitizeFilename(primary.originalname)} …)` : sanitizeFilename(primary.originalname))
      : 'sample-shop-walkthrough.mp4';
    // One fingerprint over everything uploaded, so the stock proof covers all photos.
    const fingerprint = sha256Short(Buffer.concat(primary ? (videoFile ? [videoFile.buffer] : photoFiles.map((f) => f.buffer)) : [fileBuffer]));

    const analysis = await analyzeShopMedia({
      fileBuffer,
      mimeType,
      filename,
      shopName: shop.shopName,
      previewFrameBase64,
      frames,
      photos: photoFiles.map((f) => ({ buffer: f.buffer, mimeType: f.mimetype })),
      forceSample: isSample
    });

    const record = db.upsertInventory({
      shopId: shop.id,
      userId: user.id,
      mediaFilename: filename,
      mediaType: mimeType,
      analysisMode: analysis.mode,
      items: analysis.items,
      totalValuationInr: analysis.totalValuationInr,
      isUserVerified: false,
      videoFingerprint: fingerprint,
      aiProvider: analysis.provider || null,
      aiModel: analysis.model || null,
      aiError: analysis.aiError || null,
      imagesAnalyzed: analysis.framesAnalyzed || 0,
      imageSource: analysis.imageSource || (isSample ? 'sample' : null),
      scannedAt: new Date().toISOString()
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'SHOP_MEDIA_ANALYZED',
      resourceType: 'inventory_record',
      resourceId: record.id,
      details: { mode: analysis.mode, model: analysis.model || null, filename, itemCount: analysis.items.length, framesAnalyzed: analysis.framesAnalyzed || 0, aiError: analysis.aiError ? String(analysis.aiError).slice(0, 200) : null }
    });

    const comparison = buildShopCoverageComparison(record.totalValuationInr);
    return res.json({
      record,
      disclaimer: analysis.disclaimer,
      notes: analysis.notes,
      framesAnalyzed: analysis.framesAnalyzed || 0,
      model: analysis.model || null,
      aiError: analysis.aiError || null,
      aiStatus: getAiStatus(),
      salesCheck: salesCheckFor(record.totalValuationInr, shop),
      comparison
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to process shop media.' });
  }
});

// Cleans one stock row from the browser. The AI's own figures (confidence,
// ranges, source) are taken from the stored scan, not from the browser, so a
// row stays "AI" only while its numbers match what the AI said; any change
// marks it "edited", and rows the AI never produced are "manual".
function sanitizeInventoryItem(it, idx, previousItems) {
  const qty = clampNumber(it.qty, 0, 100000, 0);
  const unitPriceInr = clampNumber(it.unitPriceInr, 0, 10000000, 0);
  const id = cleanString(it.id, 40) || `itm_manual_${Date.now()}_${idx + 1}`;
  const prev = previousItems.find((p) => p.id === id);
  const name = cleanString(it.name, 80) || 'Unnamed Stock Item';
  const category = cleanString(it.category, 40) || 'Other';
  const base = { id, name, category, qty, unitPriceInr, totalInr: Math.round(qty * unitPriceInr) };
  if (!prev || !['ai', 'sample'].includes(prev.source)) {
    if (prev && prev.source === 'edited') {
      return { ...prev, ...base };
    }
    return { ...base, source: 'manual', confidence: 1 };
  }
  const changed = prev.qty !== qty || prev.unitPriceInr !== unitPriceInr || prev.name !== name || prev.category !== category;
  return {
    ...prev,
    ...base,
    source: changed ? 'edited' : prev.source,
    ...(changed ? { aiOriginal: { name: prev.name, qty: prev.qty, unitPriceInr: prev.unitPriceInr } } : {})
  };
}

// Creates an empty manual stock list, used when no scan exists yet or the AI
// request could not be made at all.
app.post('/api/shop/inventory', (req, res) => {
  const user = getEffectiveUser(req);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const items = rawItems.slice(0, 50).map((it, idx) => sanitizeInventoryItem(it, idx, []));
  const totalValuationInr = items.reduce((sum, r) => sum + r.totalInr, 0);
  const record = db.upsertInventory({
    shopId: shop.id,
    userId: user.id,
    mediaFilename: null,
    mediaType: null,
    analysisMode: 'manual_entry',
    items,
    totalValuationInr,
    isUserVerified: false,
    videoFingerprint: sha256Short(Buffer.from(`manual-${user.id}-${Date.now()}`)),
    aiProvider: null,
    aiModel: null,
    aiError: cleanString(req.body?.aiError, 300) || null
  });
  db.recordAudit({
    actorUserId: user.id,
    action: 'SHOP_INVENTORY_MANUAL_CREATED',
    resourceType: 'inventory_record',
    resourceId: record.id,
    details: { itemCount: items.length }
  });
  return res.status(201).json({
    record,
    salesCheck: items.length ? salesCheckFor(totalValuationInr, shop) : null,
    comparison: buildShopCoverageComparison(totalValuationInr)
  });
});

app.put('/api/shop/inventory/:id', (req, res) => {
  const user = getEffectiveUser(req);
  const existing = db.state.inventoryRecords.find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ error: 'Inventory record not found.' });
  if (user.role !== 'admin' && existing.userId !== user.id) {
    return res.status(403).json({ error: 'You can only edit your own stock list.' });
  }

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  if (rawItems.length === 0) return res.status(400).json({ error: 'Inventory must contain at least one item.' });

  const items = rawItems.slice(0, 50).map((it, idx) => sanitizeInventoryItem(it, idx, existing.items || []));

  const totalValuationInr = items.reduce((s, r) => s + r.totalInr, 0);
  const updated = db.upsertInventory({
    id: existing.id,
    items,
    totalValuationInr,
    isUserVerified: req.body.isUserVerified !== false
  });

  db.recordAudit({
    actorUserId: user.id,
    action: 'SHOP_INVENTORY_UPDATED',
    resourceType: 'inventory_record',
    resourceId: updated.id,
    details: { totalValuationInr, isUserVerified: updated.isUserVerified }
  });

  const shop = db.getShops().find((sh) => sh.id === updated.shopId) || db.getShopByUserId(user.id) || db.getShops()[0];
  return res.json({
    record: updated,
    salesCheck: salesCheckFor(totalValuationInr, shop),
    comparison: buildShopCoverageComparison(totalValuationInr)
  });
});

// Paytm right-to-win check: compares the AI stock value with the shop's own
// consented Paytm payment volume. Bands are months of sales a shop of this type
// plausibly holds as stock plus fittings (assumptions to tune with real data).
const STOCK_BANDS = [
  { match: /kirana|grocery|general/i, label: 'kirana / general store', low: 0.4, high: 2.0 },
  { match: /electronic|mobile|appliance/i, label: 'electronics shop', low: 0.6, high: 3.0 },
  { match: /pharma|chemist|medical/i, label: 'pharmacy', low: 0.5, high: 2.5 },
  { match: /.*/, label: 'retail shop', low: 0.3, high: 2.5 }
];
const DAYS_PER_MONTH = 30;

// Two statuses are shown to the merchant: "Within expected range" or "Needs
// manual review". Only a value ABOVE the band blocks payment (over-declaring
// raises the insurer's risk); a value below it is flagged for review but can
// still be bought, because under-declaring only hurts the merchant.
// Sums the shop's demo Soundbox ledger: last 30 days vs the 30 before, for a trend.
function summarizeSales(shop) {
  if (!shop) return null;
  const rows = db.getSalesForShop(shop.id);
  if (!rows.length) return null;
  const sum = (list) => list.reduce((s, r) => s + Number(r.amountInr || 0), 0);
  const last30 = rows.slice(-30);
  const prev30 = rows.slice(-60, -30);
  const last30Inr = sum(last30);
  const prev30Inr = sum(prev30);
  const trendPct = prev30Inr > 0 ? Math.round(((last30Inr - prev30Inr) / prev30Inr) * 100) : 0;
  const best = rows.reduce((b, r) => (r.amountInr > b.amountInr ? r : b), rows[0]);
  return {
    source: 'Paytm Soundbox payments (demo ledger)',
    days: rows.length,
    fromDate: rows[0].date,
    toDate: rows[rows.length - 1].date,
    last30Inr,
    prev30Inr,
    total90Inr: sum(rows),
    trendPct,
    avgDailyInr: Math.round(last30Inr / Math.max(1, last30.length)),
    paymentsLast30: last30.reduce((s, r) => s + Number(r.paymentsCount || 0), 0),
    bestDay: { date: best.date, amountInr: best.amountInr },
    series: rows.map((r) => ({ date: r.date, amountInr: r.amountInr, paymentsCount: r.paymentsCount }))
  };
}

function salesCheckFor(totalValuationInr, shop) {
  return assessStockAgainstSales(totalValuationInr, shop, summarizeSales(shop));
}

function assessStockAgainstSales(totalValuationInr, shop, sales = null) {
  const monthly = Number(sales?.last30Inr) || Number(shop?.monthlyVolumeInr) || 0;
  if (!monthly) {
    return { status: 'no_data', statusLabel: 'No sales data', message: 'No Paytm payment history available to cross-check this stock value.' };
  }
  const band = STOCK_BANDS.find((b) => b.match.test(String(shop.category || '')));
  // A rising sales trend (e.g. stocking up before a festival) raises the upper
  // bound by the same share, capped at +50%. A falling trend leaves it alone.
  const trendPct = Number(sales?.trendPct) || 0;
  const trendLift = Math.min(0.5, Math.max(0, trendPct / 100));
  const lowInr = Math.round(monthly * band.low);
  const highInr = Math.round(monthly * band.high * (1 + trendLift));
  const value = Number(totalValuationInr) || 0;
  const dailySalesInr = Math.round(monthly / DAYS_PER_MONTH);
  const stockDays = dailySalesInr > 0 ? Math.round(value / dailySalesInr) : 0;
  const status = value === 0 ? 'no_stock' : value < lowInr ? 'low' : value > highInr ? 'high' : 'within';
  const fmt = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const bandDaysLow = Math.round(band.low * DAYS_PER_MONTH);
  const bandDaysHigh = Math.round(band.high * (1 + trendLift) * DAYS_PER_MONTH);
  const messages = {
    within: `Your estimated stock of ${fmt(value)} equals about ${stockDays} days of Paytm sales, inside the ${bandDaysLow}–${bandDaysHigh} days expected for a ${band.label}.`,
    high: `Your estimated stock of ${fmt(value)} equals about ${stockDays} days of Paytm sales, above the ${bandDaysHigh} days (${fmt(highInr)}) expected for a ${band.label}. A reviewer will check it before cover is issued.`,
    low: `Your estimated stock of ${fmt(value)} equals about ${stockDays} days of Paytm sales, below the ${bandDaysLow} days (${fmt(lowInr)}) usually seen for a ${band.label}. Some shelves may have been missed: please check and add them.`,
    no_stock: 'Add stock items to compare them with your Paytm sales.'
  };
  return {
    status,
    statusLabel: status === 'within' ? 'Within expected range' : status === 'no_stock' ? 'No stock yet' : 'Needs manual review',
    reviewReason: status === 'high' ? 'above_expected' : status === 'low' ? 'below_expected' : null,
    needsReview: status === 'high',
    stockValueInr: value,
    monthlyVolumeInr: monthly,
    dailySalesInr,
    stockDays,
    bandMonthsLow: band.low,
    bandMonthsHigh: band.high,
    bandDaysLow,
    bandDaysHigh,
    expectedLowInr: lowInr,
    expectedHighInr: highInr,
    ratioToMonthlySales: Number((value / monthly).toFixed(2)),
    shopType: band.label,
    message: messages[status],
    salesSource: sales ? `last 30 days of Soundbox payments (${sales.fromDate} to ${sales.toDate} ledger)` : 'monthly Paytm volume on your profile',
    trendPct: sales ? trendPct : null,
    trendLiftPct: Math.round(trendLift * 100),
    basis: `${sales ? 'Last 30 days of Soundbox payments' : 'Monthly Paytm sales'} ${fmt(monthly)} ÷ ${DAYS_PER_MONTH} = ${fmt(dailySalesInr)} a day. Expected stock for a ${band.label}: ${band.low}–${band.high} months of sales (${bandDaysLow}–${bandDaysHigh} days)${trendLift > 0 ? `, upper bound raised ${Math.round(trendLift * 100)}% because sales grew ${trendPct}% on the month before` : ''}. Uses your consented Paytm payment data only for this check; the bands are demo assumptions.`
  };
}

// Pricing comes from the shop products in data/seed.js: the fixed plan's own
// cover and premium, and an AI-sized rate taken from the AI product's base
// premium ÷ its reference cover (₹1,480 / ₹4,00,000 = 0.37%).
function getShopPricingConfig() {
  const fixed = db.getProductById('prod_shop_fixed') || {};
  const ai = db.getProductById('prod_shop_ai') || {};
  const fixedSum = Number(fixed.coverageAmountInr) || 200000;
  const fixedPremium = Number(fixed.basePremiumInr) || 999;
  const rate = Number(ai.basePremiumInr) > 0 && Number(ai.coverageAmountInr) > 0
    ? Number(ai.basePremiumInr) / Number(ai.coverageAmountInr)
    : 0.0037;
  return { fixedSum, fixedPremium, rate, minPremium: fixedPremium, minSum: 100000, roundTo: 50000, fixedName: fixed.name, aiName: ai.name };
}

function buildShopCoverageComparison(totalValuationInr) {
  const cfg = getShopPricingConfig();
  const value = Math.max(0, Number(totalValuationInr) || 0);
  const roundedSum = Math.max(cfg.minSum, Math.ceil(value / cfg.roundTo) * cfg.roundTo);
  const aiPremium = Math.max(cfg.minPremium, Math.round(roundedSum * cfg.rate));
  const gapInr = Math.max(0, value - cfg.fixedSum);
  // Illustrates the average (under-insurance) clause: a partial loss is paid in
  // proportion to sum insured / value at risk.
  const exampleLossInr = Math.min(100000, value);
  const payoutShare = (sumInsured) => (value > 0 ? Math.min(1, sumInsured / value) : 1);
  const payoutOnExampleLoss = (sumInsured) => Math.min(
    sumInsured,
    Math.round(exampleLossInr * payoutShare(sumInsured))
  );
  const recommendedPlan = value <= 0
    ? null
    : gapInr > 0
      ? 'ai'
      : cfg.fixedSum > roundedSum && cfg.fixedPremium <= aiPremium
        ? 'fixed'
        : cfg.fixedSum === roundedSum && cfg.fixedPremium === aiPremium
          ? 'tie'
          : 'ai';
  const ratePct = Number((cfg.rate * 100).toFixed(2));

  return {
    totalValuationInr: value,
    estimatedStockValueInr: value,
    recommendedCoverInr: roundedSum,
    fixedCoverInr: cfg.fixedSum,
    recommendedPlan,
    underInsured: gapInr > 0,
    underInsuredGapInr: gapInr,
    underInsuranceWarning: gapInr > 0
      ? `Your stock (₹${value.toLocaleString('en-IN')}) is worth ₹${gapInr.toLocaleString('en-IN')} more than the fixed ₹${cfg.fixedSum.toLocaleString('en-IN')} cover. Under the fixed plan you would be under-insured, and partial losses would be paid only in proportion (${Math.round(payoutShare(cfg.fixedSum) * 100)}%).`
      : null,
    aiSized: {
      productId: 'prod_shop_ai',
      name: cfg.aiName || 'Kavach Dukandar AI-Sized Cover',
      sumInsuredInr: roundedSum,
      annualPremiumInr: aiPremium,
      dailyCostInr: Number((aiPremium / 365).toFixed(1)),
      extraCoverAboveStockInr: Math.max(0, roundedSum - value),
      coverageRatioPct: value > 0 ? Math.min(100, Math.round((roundedSum / value) * 100)) : 100,
      payoutSharePct: Math.round(payoutShare(roundedSum) * 100),
      payoutOnExampleLossInr: payoutOnExampleLoss(roundedSum)
    },
    fixedPlan: {
      productId: 'prod_shop_fixed',
      name: cfg.fixedName || 'Kavach Dukandar Fixed Starter Plan',
      sumInsuredInr: cfg.fixedSum,
      annualPremiumInr: cfg.fixedPremium,
      dailyCostInr: Number((cfg.fixedPremium / 365).toFixed(1)),
      extraCoverAboveStockInr: Math.max(0, cfg.fixedSum - value),
      coverageRatioPct: value > 0 ? Math.min(100, Math.round((cfg.fixedSum / value) * 100)) : 100,
      underinsuredGapInr: gapInr,
      payoutSharePct: Math.round(payoutShare(cfg.fixedSum) * 100),
      payoutOnExampleLossInr: payoutOnExampleLoss(cfg.fixedSum)
    },
    exampleLossInr,
    pricingBasis: `AI-sized cover = stock value rounded up to the next ₹${cfg.roundTo.toLocaleString('en-IN')} (minimum ₹${cfg.minSum.toLocaleString('en-IN')}). Premium = ${ratePct}% of cover, minimum ₹${cfg.minPremium.toLocaleString('en-IN')}/yr.`,
    premiumNote: `Indicative premium at a demo rate of ${ratePct}%, subject to insurer approval. The final price and cover are set by the partner insurer.`,
    exampleNote: 'Illustrative calculation only, capped by the estimated stock value. Actual claim payouts depend on the policy terms, deductibles and the insurer\'s assessment, and are not guaranteed.',
    exclusions: [
      'Theft without forced/violent entry is not covered.',
      'Stock stored outside the registered shop premises is excluded.',
      'Unverified AI estimates must be confirmed by merchant before policy binding.'
    ]
  };
}

// Live quote while the merchant edits the stock list: no data is written.
app.get('/api/shop/sales-history', (req, res) => {
  const user = getEffectiveUser(req);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  return res.json({ shop: { id: shop.id, shopName: shop.shopName }, sales: summarizeSales(shop) });
});

app.post('/api/shop/quote', (req, res) => {
  const user = getEffectiveUser(req);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  const value = clampNumber(req.body?.totalValuationInr, 0, 1e10, 0);
  return res.json({
    salesCheck: salesCheckFor(value, shop),
    comparison: buildShopCoverageComparison(value)
  });
});

// ==========================================
// 5. MODULE 2: AI FAMILY INSURANCE ASSISTANT
// ==========================================
app.get('/api/family/products', (_req, res) => {
  res.json({
    products: db.getProducts('family'),
    pospSample: db.getShops()[0]
  });
});

async function handleAssistantChat(req, res) {
  const user = getEffectiveUser(req);
  const question = cleanString(req.body.question, 600);
  const lang = ['en', 'hi', 'kn'].includes(req.body.lang) ? req.body.lang : 'en';
  const policyText = cleanString(req.body.policyText || '', 12000);

  if (!question) return res.status(400).json({ error: 'Please enter a question.' });

  const isShopCover = req.body.context === 'shop_cover';
  const products = isShopCover ? db.getProducts('shop') : db.getProducts();
  const userPolicies = db.getPoliciesForUser(user);
  const groundingText = isShopCover ? buildShopCoverFacts(user) : policyText;
  const reply = await answerFamilyQuestion({ question, lang, policyText: groundingText, products, userPolicies });

  db.recordAudit({
    actorUserId: user.id,
    action: 'FAMILY_AI_QUESTION_ANSWERED',
    resourceType: 'ai_assistant',
    details: { lang, mode: reply.mode, flagWaitingPeriod: reply.flagWaitingPeriod, context: isShopCover ? 'shop_cover' : 'general' }
  });

  return res.json(reply);
}

// Facts about the cover on the merchant's screen, used to ground the
// "Ask about this cover" assistant on the shop page.
function buildShopCoverFacts(user) {
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  const inv = db.getLatestInventory(user.id);
  const value = inv?.totalValuationInr || 0;
  const cmp = buildShopCoverageComparison(value);
  const fmt = (n) => `Rs ${Math.round(n).toLocaleString('en-IN')}`;
  return [
    `Shop: ${shop.shopName}, ${shop.category}, ${shop.city}.`,
    inv
      ? `Latest stock list: ${inv.items.length} lines worth ${fmt(value)}, ${inv.isUserVerified ? 'verified by the merchant' : 'not yet verified by the merchant'}.`
      : 'No stock scan has been done yet.',
    `AI-sized cover on offer: sum insured ${fmt(cmp.aiSized.sumInsuredInr)}, indicative premium ${fmt(cmp.aiSized.annualPremiumInr)} per year (about ${fmt(cmp.aiSized.dailyCostInr)} per day). ${cmp.premiumNote}`,
    `Fixed plan: sum insured ${fmt(cmp.fixedPlan.sumInsuredInr)} for ${fmt(cmp.fixedPlan.annualPremiumInr)} per year.`,
    `Under-insurance: on a ${fmt(cmp.exampleLossInr)} loss the fixed plan pays about ${fmt(cmp.fixedPlan.payoutOnExampleLossInr)} and the sized cover about ${fmt(cmp.aiSized.payoutOnExampleLossInr)}, because a partial loss is paid in proportion to sum insured divided by stock value.`,
    'Covered perils: fire, flood, and burglary with forced or violent entry.',
    `Exclusions: ${cmp.exclusions.join(' ')}`,
    'Claims: the merchant starts a claim in the app, uploads photos of the damage, an FIR or fire brigade report, and invoices. The AI drafts a loss list against the dated stock proof. The partner insurer decides every claim.',
    'Free-look: the policy can be cancelled within the free-look period shown in the policy document. Cover is never a condition of a Paytm loan.'
  ].join('\n');
}

// Family profile: members and simple, rule-based cover suggestions by age.
// These are rules (not AI), shown with the reason for each.
const RELATIONS = ['self', 'spouse', 'child', 'parent', 'sibling', 'other'];
function suggestFamilyCover(members) {
  const out = [];
  const adults = members.filter((m) => m.age >= 18 && m.age < 60);
  const seniors = members.filter((m) => m.age >= 60);
  const kids = members.filter((m) => m.age < 18);
  const earners = members.filter((m) => m.earns);
  if (members.length >= 2) {
    out.push({ productId: 'prod_family_bundle', title: 'Family Shield Bundle for the whole family', reason: `${members.length} members: one bundle (hospital cash, accident and term cover) is simpler than separate plans.` });
  }
  if (earners.length) {
    out.push({ productId: 'prod_family_bundle', title: `Term life cover on ${earners.map((m) => m.name).join(', ')}`, reason: 'The family depends on this income. The bundle includes ₹2 lakh small life cover.' });
  }
  if (seniors.length) {
    out.push({ productId: 'prod_family_hosp', title: `Hospital cash for ${seniors.map((m) => m.name).join(', ')}`, reason: 'Hospital stays are more likely after 60. Note: existing illnesses such as diabetes are covered only after the 24-month waiting period.', warning: true });
  }
  if (kids.length) {
    out.push({ productId: 'prod_family_bundle', title: `Accident cover that includes ${kids.map((m) => m.name).join(', ')}`, reason: 'Children are most often hurt in accidents; accident cover starts from day 1.' });
  }
  if (!out.length && adults.length) {
    out.push({ productId: 'prod_family_hosp', title: 'Hospital cash micro-cover', reason: '₹1,000 for each day in hospital, from ₹699 a year.' });
  }
  const seen = new Set();
  return out.filter((s) => { const k = s.title; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
}

app.get('/api/family/members', (req, res) => {
  const user = getEffectiveUser(req);
  const members = db.getFamilyMembers(user.id);
  return res.json({ members, suggestions: suggestFamilyCover(members), basis: 'Rule-based suggestions by age and earning status, not AI. The insurer decides eligibility.' });
});

app.post('/api/family/members', (req, res) => {
  const user = getEffectiveUser(req);
  const name = cleanString(req.body?.name, 60);
  const relation = RELATIONS.includes(req.body?.relation) ? req.body.relation : 'other';
  const age = Math.round(clampNumber(req.body?.age, 0, 110, NaN));
  if (!name) return res.status(400).json({ error: 'Name is required.' });
  if (!Number.isFinite(age)) return res.status(400).json({ error: 'Age must be a number from 0 to 110.' });
  if (db.getFamilyMembers(user.id).length >= 10) return res.status(400).json({ error: 'You can add up to 10 family members.' });
  const member = db.addFamilyMember({ userId: user.id, name, relation, age, earns: Boolean(req.body?.earns) });
  db.recordAudit({ actorUserId: user.id, action: 'FAMILY_MEMBER_ADDED', resourceType: 'family_member', resourceId: member.id, details: { relation, age } });
  const members = db.getFamilyMembers(user.id);
  return res.status(201).json({ member, members, suggestions: suggestFamilyCover(members) });
});

app.delete('/api/family/members/:id', (req, res) => {
  const user = getEffectiveUser(req);
  const removed = db.removeFamilyMember(user.id, cleanString(req.params.id, 60));
  if (!removed) return res.status(404).json({ error: 'Family member not found.' });
  db.recordAudit({ actorUserId: user.id, action: 'FAMILY_MEMBER_REMOVED', resourceType: 'family_member', resourceId: req.params.id });
  const members = db.getFamilyMembers(user.id);
  return res.json({ members, suggestions: suggestFamilyCover(members) });
});

app.post('/api/family/chat', handleAssistantChat);
app.post('/api/assistant/chat', handleAssistantChat);

app.post('/api/family/analyze-policy-pdf', uploadPdfOrDoc.single('policyPdf'), async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    if (!req.file) return res.status(400).json({ error: 'Please upload a PDF or text policy document.' });

    let rawText = '';
    if (req.file.mimetype === 'application/pdf') {
      const parsed = await pdfParse(req.file.buffer);
      rawText = parsed.text || '';
    } else if (req.file.mimetype === 'text/plain') {
      rawText = req.file.buffer.toString('utf8');
    } else {
      return res.status(400).json({ error: 'Policy analyzer requires a PDF or plain-text policy document.' });
    }

    const filename = sanitizeFilename(req.file.originalname);
    const analysis = analyzePolicyPdfText({ rawText, filename });
    const lang = ['en', 'hi', 'kn'].includes(req.body?.lang) ? req.body.lang : 'en';
    analysis.explainer = await explainPolicyText({ rawText, lang });

    db.recordAudit({
      actorUserId: user.id,
      action: 'POLICY_PDF_ANALYZED',
      resourceType: 'policy_document',
      details: { filename, characterCount: analysis.characterCount, explainer: analysis.explainer?.mode, model: analysis.explainer?.model || null }
    });

    return res.json(analysis);
  } catch (err) {
    return res.status(400).json({ error: `Could not parse policy PDF: ${err.message}` });
  }
});

// ==========================================
// 6. MODULE 3: CONTEXT-AWARE INSURANCE ENGINE
// ==========================================
app.get('/api/moment/overview', (req, res) => {
  const user = getEffectiveUser(req);
  const transactions = db.getTransactionsForUser(user.id);
  const recommendations = db.getRecommendationsForUser(user.id);
  const preferences = db.getMomentPreferences(user.id);
  res.json({ transactions, recommendations, preferences, products: db.getProducts('moment') });
});

app.post('/api/moment/evaluate', (req, res) => {
  const user = getEffectiveUser(req);
  const merchantOrTitle = cleanString(req.body.merchantOrTitle, 120);
  const amountInr = clampNumber(req.body.amountInr, 1, 10000000, 0);
  const requestedCategory = cleanString(req.body.category, 40);

  if (!merchantOrTitle || amountInr <= 0) {
    return res.status(400).json({ error: 'Transaction title and positive amount are required.' });
  }

  const prefs = db.getMomentPreferences(user.id);
  const evaluation = evaluateTransactionContext({ merchantOrTitle, amountInr, requestedCategory, prefs });

  const tx = db.createTransaction({
    userId: user.id,
    merchantOrTitle,
    category: evaluation.category,
    amountInr,
    contextTags: evaluation.tags
  });

  const rec = db.createRecommendation({
    userId: user.id,
    transactionId: tx.id,
    decision: evaluation.decision,
    riskScore: evaluation.riskScore,
    relevanceScore: evaluation.relevanceScore,
    suggestedProductId: evaluation.suggestedProductId,
    explanation: evaluation.explanation,
    safeguardTriggered: evaluation.safeguardTriggered,
    userAction: evaluation.decision === 'offered' ? 'pending' : 'ignored'
  });

  if (evaluation.decision === 'offered') {
    db.updateMomentPreferences(user.id, {
      offersShownThisWeek: prefs.offersShownThisWeek + 1
    });
  }

  db.recordAudit({
    actorUserId: user.id,
    action: `CONTEXT_ENGINE_${evaluation.decision.toUpperCase()}`,
    resourceType: 'ai_recommendation',
    resourceId: rec.id,
    details: { category: evaluation.category, riskScore: evaluation.riskScore, safeguard: evaluation.safeguardTriggered }
  });

  return res.json({ transaction: tx, recommendation: rec, preferences: db.getMomentPreferences(user.id) });
});

app.post('/api/moment/recommendation/:id/action', (req, res) => {
  const user = getEffectiveUser(req);
  const action = ['accepted', 'dismissed', 'ignored'].includes(req.body.action) ? req.body.action : 'dismissed';
  const rec = db.state.aiRecommendations.find((r) => r.id === req.params.id);
  if (!rec) return res.status(404).json({ error: 'Recommendation not found.' });

  rec.userAction = action;
  const prefs = db.getMomentPreferences(user.id);
  if (action === 'accepted') {
    prefs.ignoredStreak = 0;
  } else {
    prefs.ignoredStreak = (prefs.ignoredStreak || 0) + 1;
  }
  db.save();

  return res.json({ recommendation: rec, preferences: prefs });
});

app.put('/api/moment/preferences', (req, res) => {
  const user = getEffectiveUser(req);
  const patch = {};
  if (typeof req.body.enabled === 'boolean') patch.enabled = req.body.enabled;
  if (typeof req.body.suppressMedicalDistress === 'boolean') patch.suppressMedicalDistress = req.body.suppressMedicalDistress;
  if (req.body.maxOffersPerWeek != null) patch.maxOffersPerWeek = clampNumber(req.body.maxOffersPerWeek, 0, 10, 2);
  if (req.body.resetCooldown === true) {
    patch.ignoredStreak = 0;
    patch.offersShownThisWeek = 0;
  }
  if (Array.isArray(req.body.categoriesEnabled)) {
    patch.categoriesEnabled = req.body.categoriesEnabled.map((c) => cleanString(c, 40)).slice(0, 10);
  }
  const updated = db.updateMomentPreferences(user.id, patch);

  db.addConsent({
    userId: user.id,
    track: 'moment',
    consentType: 'context_offer_preferences_updated',
    exclusionsAcknowledged: true,
    dataSharingAgreed: Boolean(updated.enabled),
    language: user.preferredLang || 'en'
  });

  return res.json({ preferences: updated });
});

function evaluateTransactionContext({ merchantOrTitle, amountInr, requestedCategory, prefs }) {
  const t = merchantOrTitle.toLowerCase();
  let category = requestedCategory || 'general_retail';
  const tags = [];

  if (/hospital|clinic|pharma|medical|chemist|lab|doctor/.test(t) || category === 'medical_emergency') {
    category = 'medical_emergency';
    tags.push('hospital', 'distress_sensitive');
  } else if (/bus|train|flight|redbus|irctc|highway|cab|intercity|ticket/.test(t) || category === 'intercity_travel') {
    category = 'intercity_travel';
    tags.push('travel', 'transit');
  } else if (/phone|laptop|mobile|electronics|tv|appliance/.test(t) || category === 'electronics') {
    category = 'electronics';
    tags.push('high_value_device');
  } else if (/fuel|petrol|diesel|kirana|grocer|milk|veg/.test(t) || category === 'daily_groceries' || category === 'fuel_commute') {
    category = /fuel|petrol|diesel/.test(t) ? 'fuel_commute' : 'daily_groceries';
    tags.push('routine', 'frequent');
  }

  // Safeguard 1: Medical / Distress suppression
  if (category === 'medical_emergency' && prefs.suppressMedicalDistress !== false) {
    return {
      category,
      tags,
      decision: 'suppressed',
      riskScore: 68,
      relevanceScore: 35,
      suggestedProductId: null,
      safeguardTriggered: 'distress_suppression',
      explanation: 'Medical/hospital payment detected. Ethical safeguard strictly suppresses insurance sales offers during moments of potential health distress.'
    };
  }

  // Safeguard 2: Opt-out / Fatigue backoff / Weekly frequency cap
  if (!prefs.enabled) {
    return {
      category,
      tags,
      decision: 'silent',
      riskScore: 40,
      relevanceScore: 50,
      suggestedProductId: null,
      safeguardTriggered: 'user_opted_out',
      explanation: 'Customer disabled contextual offers in preference settings. AI remains silent.'
    };
  }
  if ((prefs.ignoredStreak || 0) >= 3) {
    return {
      category,
      tags,
      decision: 'silent',
      riskScore: 60,
      relevanceScore: 70,
      suggestedProductId: null,
      safeguardTriggered: 'fatigue_backoff_30d',
      explanation: '3 consecutive offers were ignored or dismissed. Automatic 30-day cooldown active to prevent spam.'
    };
  }
  if ((prefs.offersShownThisWeek || 0) >= (prefs.maxOffersPerWeek ?? 2)) {
    return {
      category,
      tags,
      decision: 'silent',
      riskScore: 55,
      relevanceScore: 65,
      suggestedProductId: null,
      safeguardTriggered: 'frequency_cap',
      explanation: `Weekly offer cap (${prefs.maxOffersPerWeek}) reached. AI stays silent.`
    };
  }

  // High-relevance contextual offers
  if (category === 'intercity_travel' && prefs.categoriesEnabled.includes('intercity_travel')) {
    return {
      category,
      tags,
      decision: 'offered',
      riskScore: 78,
      relevanceScore: 92,
      suggestedProductId: 'prod_moment_transit',
      safeguardTriggered: null,
      explanation: `Intercity travel transaction (₹${amountInr}) carries elevated transit risk. Optional ₹9 trip accident cover is offered once at checkout—never pre-ticked.`
    };
  }

  if (category === 'electronics' && amountInr >= 5000 && prefs.categoriesEnabled.includes('electronics')) {
    return {
      category,
      tags,
      decision: 'offered',
      riskScore: 64,
      relevanceScore: 81,
      suggestedProductId: 'prod_moment_gadget',
      safeguardTriggered: null,
      explanation: `High-value electronics purchase (₹${amountInr}). Accidental and liquid damage cover (up to ₹50,000) is relevant and shown as an optional unticked choice.`
    };
  }

  return {
    category,
    tags,
    decision: 'silent',
    riskScore: 14,
    relevanceScore: 18,
    suggestedProductId: null,
    safeguardTriggered: 'relevance_threshold',
    explanation: `Routine low-risk transaction (${category}). Relevance score below offer threshold; AI stays silent.`
  };
}

// Smart nudges: re-checks the user's recent payments with the same context
// engine and safeguards (medical suppression, opt-outs, cooldown, weekly cap).
// Read-only: nothing is offered automatically or added to any checkout.
app.get('/api/moment/nudges', (req, res) => {
  const user = getEffectiveUser(req);
  const prefs = db.getMomentPreferences(user.id);
  const owned = new Set(db.getPoliciesForUser(user).filter((p) => p.status === 'active').map((p) => p.productId));
  const recent = db.getTransactionsForUser(user.id)
    .filter((t) => Date.now() - new Date(t.occurredAt || t.createdAt || 0).getTime() < 7 * 86400000)
    .slice(0, 10);
  const nudges = [];
  for (const t of recent) {
    const ev = evaluateTransactionContext({ merchantOrTitle: t.merchantOrTitle, amountInr: t.amountInr, requestedCategory: t.category, prefs });
    if (ev.decision !== 'offered' || !ev.suggestedProductId || owned.has(ev.suggestedProductId)) continue;
    // A trip cover only makes sense before the trip: travel nudges expire after 24 hours.
    const ageMs = Date.now() - new Date(t.occurredAt || t.createdAt || 0).getTime();
    if (ev.category === 'intercity_travel' && ageMs > 86400000) continue;
    const product = db.getProductById(ev.suggestedProductId);
    if (!product) continue;
    nudges.push({
      transactionId: t.id,
      paidTo: t.merchantOrTitle,
      amountInr: t.amountInr,
      occurredAt: t.occurredAt || t.createdAt,
      productId: product.id,
      productName: product.name,
      premiumInr: product.basePremiumInr,
      coverageAmountInr: product.coverageAmountInr,
      why: ev.explanation,
      relevanceScore: ev.relevanceScore
    });
    if (nudges.length >= 2) break;
  }
  return res.json({ nudges, note: 'Optional offers based on your recent payments. Never pre-selected, never added to checkout, and never shown for medical payments.' });
});

// ==========================================
// 7. INSURANCE WALLET
// ==========================================
app.get('/api/wallet/policies', (req, res) => {
  const user = getEffectiveUser(req);
  const policies = db.getPoliciesForUser(user);
  const now = Date.now();

  const enriched = policies.map((pol) => {
    const product = db.getProductById(pol.productId);
    const daysToRenewal = Math.ceil((new Date(pol.renewalDate).getTime() - now) / (1000 * 60 * 60 * 24));
    return {
      ...pol,
      exclusions: product?.exclusions || [],
      requiredClaimDocs: product?.requiredClaimDocs || [],
      waitingPeriodDays: product?.waitingPeriodDays || 0,
      preExistingWaitingMonths: product?.preExistingWaitingMonths || 0,
      daysToRenewal,
      renewalSoon: pol.status === 'active' && daysToRenewal <= 45 && daysToRenewal >= 0
    };
  });

  const reminders = enriched
    .filter((p) => p.renewalSoon)
    .map((p) => ({
      policyId: p.id,
      policyNumber: p.policyNumber,
      title: p.title,
      renewalDate: p.renewalDate,
      daysRemaining: p.daysToRenewal
    }));

  res.json({ policies: enriched, reminders });
});

app.get('/api/wallet/policies/:id/document', (req, res) => {
  const user = getEffectiveUser(req);
  const pol = db.getPolicyById(req.params.id);
  if (!pol) return res.status(404).json({ error: 'Policy not found.' });
  if (user.role !== 'admin' && pol.userId !== user.id) {
    return res.status(403).json({ error: 'Not authorized to download this policy.' });
  }
  const product = db.getProductById(pol.productId);
  const holder = db.getUserById(pol.userId);

  const summaryText = [
    '====================================================',
    '        PAYTM RAKSHA — POLICY INFORMATION SUMMARY',
    '====================================================',
    `Policy Number       : ${pol.policyNumber}`,
    `Product             : ${pol.title}`,
    `Policyholder        : ${holder?.fullName || 'Demo Customer'} (${holder?.email || ''})`,
    `Insurer             : ${pol.insurerName}`,
    `Partner Verify Ref  : ${pol.partnerVerificationRef || 'Pending'}`,
    `Status              : ${pol.status.toUpperCase()}`,
    `Coverage Amount     : INR ${Number(pol.coverageAmountInr).toLocaleString('en-IN')}`,
    `Premium Paid        : INR ${Number(pol.premiumAmountInr).toLocaleString('en-IN')}`,
    `Issued At           : ${pol.issuedAt}`,
    `Renewal / Expiry    : ${pol.renewalDate}`,
    '',
    'Key Waiting Periods & Exclusions:',
    ...(product?.exclusions || ['Standard policy exclusions apply.']).map((e, i) => `  ${i + 1}. ${e}`),
    '',
    'Required Claim Documents:',
    ...(product?.requiredClaimDocs || ['Claim Form', 'ID Proof']).map((d, i) => `  ${i + 1}. ${d}`),
    '',
    'DISCLAIMER: Prototype demonstration summary. Not an actual binding insurance contract.',
    '===================================================='
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${pol.policyNumber}-summary.txt"`);
  return res.send(summaryText);
});

// ==========================================
// 8. AI CLAIM MANAGEMENT
// ==========================================
app.get('/api/claims', (req, res) => {
  const user = getEffectiveUser(req);
  const claims = db.getClaimsForUser(user);
  const policies = db.getPoliciesForUser(user);
  res.json({ claims, policies });
});

app.post('/api/claims', (req, res) => {
  const user = getEffectiveUser(req);
  const policyId = cleanString(req.body.policyId, 60);
  const incidentDate = cleanString(req.body.incidentDate, 20);
  const incidentSummary = cleanString(req.body.incidentSummary, 800);
  const claimedAmountInr = clampNumber(req.body.claimedAmountInr, 100, 10000000, 0);

  const policy = db.getPolicyById(policyId);
  if (!policy) return res.status(404).json({ error: 'Selected policy not found.' });
  if (user.role !== 'admin' && policy.userId !== user.id) {
    return res.status(403).json({ error: 'You can only initiate claims on your own policies.' });
  }
  if (!incidentDate || incidentSummary.length < 10) {
    return res.status(400).json({ error: 'Incident date and a brief description (10+ chars) are required.' });
  }

  const product = db.getProductById(policy.productId);
  const requiredDocs = product?.requiredClaimDocs || ['Supporting Evidence', 'Bank Account Verification'];

  const claim = db.createClaim({
    claimNumber: `CLM-RK-${Math.floor(1000 + Math.random() * 9000)}`,
    policyId: policy.id,
    userId: user.id,
    incidentDate,
    incidentSummary,
    claimedAmountInr,
    status: 'documents_pending',
    missingDocuments: requiredDocs,
    aiGuidance: `Claim started for ${policy.policyNumber}. Please upload the ${requiredDocs.length} required documents below. Note: Kavach AI assists with document completeness only; the partner insurer makes all approval or payout decisions.`
  });

  db.recordAudit({
    actorUserId: user.id,
    action: 'CLAIM_INITIATED',
    resourceType: 'claim',
    resourceId: claim.id,
    details: { claimNumber: claim.claimNumber, policyNumber: policy.policyNumber }
  });

  return res.status(201).json({ claim });
});

app.post('/api/claims/:id/documents', uploadPdfOrDoc.single('document'), async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const claim = db.getClaimById(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    if (user.role !== 'admin' && claim.userId !== user.id) {
      return res.status(403).json({ error: 'Not authorized to upload documents for this claim.' });
    }
    if (['approved', 'rejected', 'settled'].includes(claim.status)) {
      return res.status(409).json({ error: 'This claim has a recorded final decision and can no longer be changed.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Please attach a PDF, image, or text document.' });

    const documentType = cleanString(req.body.documentType, 80) || 'Supporting Document';
    const filename = sanitizeFilename(req.file.originalname);
    let rawText = '';
    if (req.file.mimetype === 'application/pdf') {
      const parsed = await pdfParse(req.file.buffer);
      rawText = parsed.text || '';
    } else if (req.file.mimetype === 'text/plain') {
      rawText = req.file.buffer.toString('utf8');
    }

    const storagePath = `claims/${claim.id}/${Date.now()}-${filename}`;
    await db.uploadFileToStorage(storagePath, req.file.buffer, req.file.mimetype);

    const extracted = extractClaimDocument({ rawText, filename, documentType });
    const doc = db.addClaimDocument({
      claimId: claim.id,
      userId: user.id,
      documentType,
      fileName: filename,
      storagePath,
      extractedFields: extracted.extractedFields,
      extractionMode: extracted.extractionMode
    });

    // Recompute missing documents
    const missing = getMissingClaimDocuments(claim, [...claim.documents, doc]);

    const nextStatus = missing.length === 0 ? 'under_insurer_review' : 'documents_pending';
    const aiGuidance = missing.length === 0
      ? 'All required checklist documents have been uploaded and parsed. Your claim packet is ready for partner insurer review (AI does not approve or reject claims).'
      : `Uploaded ${documentType}. Still missing: ${missing.join(', ')}. Upload these to complete insurer submission.`;

    const updatedClaim = db.updateClaim(claim.id, {
      missingDocuments: missing,
      status: nextStatus,
      aiGuidance
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'CLAIM_DOCUMENT_UPLOADED',
      resourceType: 'claim',
      resourceId: claim.id,
      details: { documentType, filename, remainingMissing: missing.length }
    });

    return res.status(201).json({ document: doc, claim: updatedClaim });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Document upload failed.' });
  }
});

app.delete('/api/claims/:id/documents/:documentId', async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const claim = db.getClaimById(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    if (user.role !== 'admin' && claim.userId !== user.id) {
      return res.status(403).json({ error: 'Not authorized to remove documents for this claim.' });
    }
    if (['approved', 'rejected', 'settled'].includes(claim.status)) {
      return res.status(409).json({ error: 'This claim has a recorded final decision and can no longer be changed.' });
    }

    const document = claim.documents.find((item) => item.id === req.params.documentId);
    if (!document) return res.status(404).json({ error: 'Claim document not found.' });
    await db.deleteFileFromStorage(document.storagePath);
    db.removeClaimDocument(claim.id, document.id);

    const remaining = claim.documents.filter((item) => item.id !== document.id);
    const missingDocuments = getMissingClaimDocuments(claim, remaining);
    const updatedClaim = db.updateClaim(claim.id, {
      missingDocuments,
      status: missingDocuments.length ? 'documents_pending' : 'under_insurer_review',
      aiGuidance: missingDocuments.length
        ? `Document removed. Still missing: ${missingDocuments.join(', ')}. Upload the correct documents to complete insurer submission.`
        : 'Required checklist documents are present. The partner insurer will review the claim; AI does not approve or reject claims.'
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'CLAIM_DOCUMENT_REMOVED',
      resourceType: 'claim',
      resourceId: claim.id,
      details: { documentType: document.documentType, filename: document.fileName }
    });
    return res.json({ removedDocumentId: document.id, claim: updatedClaim });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unable to remove claim document.' });
  }
});

function getMissingClaimDocuments(claim, documents) {
  const policy = db.getPolicyById(claim.policyId);
  const product = db.getProductById(policy?.productId);
  const required = product?.requiredClaimDocs || [];
  const uploadedTypes = new Set(documents.map((document) => document.documentType.toLowerCase()));
  return required.filter((requiredDocument) => {
    const normalized = requiredDocument.toLowerCase();
    return ![...uploadedTypes].some((uploaded) => normalized.includes(uploaded) || uploaded.includes(normalized.split(' ')[0]));
  });
}

// AI claim re-scan for shop policies: post-incident photos are compared with
// the dated stock list behind the policy, and the AI drafts a loss list.
const uploadClaimPhotos = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error('Upload JPG, PNG or WEBP photos of the damage.'), ok);
  }
});

function findClaimBaseline(policy, claimUserId) {
  const fromPolicy = policy?.metadata?.inventoryRecordId ? db.getInventoryById(policy.metadata.inventoryRecordId) : null;
  if (fromPolicy) return fromPolicy;
  const own = db.getInventoryForUser(claimUserId);
  return own.find((r) => r.isUserVerified) || own[0] || null;
}

app.post('/api/claims/:id/damage-scan', uploadClaimPhotos.array('photos', 4), async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const claim = db.getClaimById(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    if (user.role !== 'admin' && claim.userId !== user.id) {
      return res.status(403).json({ error: 'Not authorized to scan damage for this claim.' });
    }
    const policy = db.getPolicyById(claim.policyId);
    if (policy?.track !== 'shop') {
      return res.status(400).json({ error: 'The AI damage re-scan is only for shop stock claims.' });
    }
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ error: 'Upload at least one photo of the damage.' });

    const baseline = findClaimBaseline(policy, claim.userId);
    if (!baseline || !baseline.items?.length) {
      return res.status(400).json({ error: 'No dated stock list was found for this policy, so there is nothing to compare the damage with.' });
    }

    const images = files.map((f) => ({ mimeType: f.mimetype, data: f.buffer.toString('base64') }));
    const result = await assessShopDamage({
      images,
      baselineItems: baseline.items,
      incidentSummary: claim.incidentSummary,
      sumInsuredInr: policy.coverageAmountInr
    });

    const fingerprint = sha256Short(Buffer.concat(files.map((f) => f.buffer)));
    for (const f of files) {
      await db.uploadFileToStorage(`claims/${claim.id}/damage-${Date.now()}-${sanitizeFilename(f.originalname)}`, f.buffer, f.mimetype);
    }

    const aiLossDraft = {
      ...result,
      baselineInventoryId: baseline.id,
      baselineValueInr: baseline.totalValuationInr,
      baselineDate: baseline.updatedAt || baseline.createdAt,
      baselineFingerprint: baseline.videoFingerprint || null,
      photoFingerprint: fingerprint,
      claimedAmountInr: claim.claimedAmountInr,
      sumInsuredInr: policy.coverageAmountInr,
      scannedAt: new Date().toISOString()
    };

    db.addClaimDocument({
      claimId: claim.id,
      userId: user.id,
      documentType: 'Post-incident Photos (AI damage re-scan)',
      fileName: files.map((f) => sanitizeFilename(f.originalname)).join(', '),
      storagePath: `claims/${claim.id}/`,
      extractedFields: {
        mode: result.mode,
        photos: files.length,
        damagedLines: result.lines.length,
        draftLossInr: result.draftLossInr,
        flaggedLines: result.flaggedCount,
        fingerprint
      },
      extractionMode: result.mode
    });

    const fmt = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    const guidance = result.mode === 'manual_entry'
      ? `${result.notes} The insurer can still assess the claim from your documents.`
      : `AI draft: ${result.lines.length} damaged line${result.lines.length === 1 ? '' : 's'} worth about ${fmt(result.draftLossInr)} against your stock proof of ${fmt(baseline.totalValuationInr)}${result.flaggedCount ? `; ${result.flaggedCount} line${result.flaggedCount === 1 ? '' : 's'} flagged for the insurer` : ''}. Check each line. The partner insurer decides the claim.`;
    // The dated stock proof and damage photos are now on file.
    const missingDocuments = result.mode === 'manual_entry'
      ? claim.missingDocuments
      : (claim.missingDocuments || []).filter((d) => !/stock .*proof|stock declaration|shop photo/i.test(d));
    const riskSignals = buildClaimRiskSignals({ ...claim, aiLossDraft }, policy, aiLossDraft);
    const updatedClaim = db.updateClaim(claim.id, {
      riskSignals,
      aiLossDraft,
      aiGuidance: guidance,
      missingDocuments,
      status: missingDocuments.length === 0 ? 'under_insurer_review' : claim.status
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'CLAIM_DAMAGE_SCANNED',
      resourceType: 'claim',
      resourceId: claim.id,
      details: { mode: result.mode, photos: files.length, lines: result.lines.length, draftLossInr: result.draftLossInr, flagged: result.flaggedCount }
    });

    return res.status(201).json({ claim: updatedClaim, draft: aiLossDraft });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Damage scan failed.' });
  }
});

// The merchant reviews and edits the AI draft, then saves it on the claim.
// Prices come from the dated stock proof (or the AI line for items outside it),
// never from the browser. Saving never approves or rejects anything: the claim
// stays with the partner insurer.
// Claim risk signals for the insurer's reviewer. Simple, explainable checks of
// the claim against the policy and the verified stock proof. A higher score
// means "look at this first"; it never approves, rejects or reduces a claim.
function buildClaimRiskSignals(claim, policy, draft) {
  const signals = [];
  const add = (code, weight, text) => signals.push({ code, weight, text });
  const issued = new Date(policy?.issuedAt || policy?.createdAt || Date.now()).getTime();
  const incident = new Date(claim.incidentDate || claim.createdAt || Date.now()).getTime();
  const daysCovered = Math.floor((incident - issued) / 86400000);
  if (daysCovered < 15) add('early_claim', 25, `Incident ${Math.max(0, daysCovered)} day${daysCovered === 1 ? '' : 's'} after the cover started.`);
  const loss = Number(draft?.draftLossInr) || 0;
  const claimed = Number(claim.claimedAmountInr) || 0;
  if (draft && claimed > 0 && loss > 0 && claimed > loss * 1.5) add('claim_above_draft', 20, `Amount claimed (₹${claimed.toLocaleString('en-IN')}) is ${Math.round(claimed / loss * 10) / 10}× the photo-based draft (₹${loss.toLocaleString('en-IN')}).`);
  if (draft && loss === 0 && (draft.lines || []).length === 0) add('no_visible_damage', 15, 'The photos showed no damage to items in the stock proof.');
  const lines = draft?.lines || [];
  const unproven = Number(draft?.unbaselinedLossInr) || 0;
  if (unproven > 0 && unproven > 0.3 * (loss + unproven)) add('unproven_items', 15, `${Math.round(unproven / (loss + unproven) * 100)}% of the visible damage is on items missing from the verified stock list.`);
  const unsure = lines.filter((l) => (l.flags || []).some((f) => ['low_confidence', 'unclear_observation'].includes(f))).length;
  if (lines.length && unsure / lines.length > 0.5) add('unclear_photos', 10, `${unsure} of ${lines.length} lines are unclear in the photos.`);
  const sumInsured = Number(policy?.coverageAmountInr) || 0;
  if (sumInsured && claimed >= 0.8 * sumInsured) add('near_sum_insured', 10, 'Amount claimed is close to the full sum insured.');
  if (claim.aiLossDraft?.photoFingerprint && claim.aiLossDraft.photoFingerprint === claim.aiLossDraft.baselineFingerprint) {
    add('same_as_stock_photo', 30, 'The damage photo is the same file as the original stock scan.');
  }
  const reused = db.state.claims.find((c) => c.id !== claim.id && c.aiLossDraft?.photoFingerprint && c.aiLossDraft.photoFingerprint === claim.aiLossDraft?.photoFingerprint);
  if (reused) add('photo_reused', 30, `The same damage photo was used on claim ${reused.claimNumber}.`);
  const score = Math.min(100, signals.reduce((s, x) => s + x.weight, 0));
  return {
    score,
    level: score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low',
    label: score >= 50 ? 'Review first' : score >= 25 ? 'Check details' : 'No unusual signals',
    signals,
    note: 'Review-priority signals for the insurer\'s reviewer, from simple rules. Not a fraud finding and not a decision.'
  };
}

app.put('/api/claims/:id/draft', (req, res) => {
  const user = getEffectiveUser(req);
  const claim = db.getClaimById(req.params.id);
  if (!claim) return res.status(404).json({ error: 'Claim not found.' });
  if (user.role !== 'admin' && claim.userId !== user.id) {
    return res.status(403).json({ error: 'You can only edit your own claim.' });
  }
  const ai = claim.aiLossDraft;
  if (!ai || !Array.isArray(ai.lines)) {
    return res.status(400).json({ error: 'Run the AI damage scan first, then review its draft.' });
  }
  const policy = db.getPolicyById(claim.policyId);
  const baseline = db.getInventoryById(ai.baselineInventoryId) || findClaimBaseline(policy, claim.userId);
  const baseById = new Map((baseline?.items || []).map((it) => [it.id, it]));
  const aiById = new Map(ai.lines.map((l) => [l.id, l]));
  const edits = Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 50) : [];

  const lines = [];
  edits.forEach((e) => {
    const orig = aiById.get(cleanString(e.id, 40));
    if (!orig || e.include === false) return;
    const base = orig.baselineItemId ? baseById.get(orig.baselineItemId) : null;
    const level = Object.prototype.hasOwnProperty.call(DAMAGE_LEVELS, e.damageLevel) ? e.damageLevel : orig.damageLevel;
    const maxQty = base ? Number(base.qty) : 100000;
    const qtyDamaged = Math.round(clampNumber(e.qtyDamaged, 0, maxQty, orig.qtyDamaged));
    const remRaw = e.qtyVisibleRemaining;
    const qtyVisibleRemaining = remRaw === null || remRaw === '' || remRaw === undefined
      ? null
      : Math.round(clampNumber(remRaw, 0, maxQty, 0));
    const unitPriceInr = base ? Number(base.unitPriceInr) || 0 : Number(orig.unitPriceInr) || 0;
    const lossSharePct = DAMAGE_LEVELS[level];
    const edited = qtyDamaged !== orig.qtyDamaged || level !== orig.damageLevel || qtyVisibleRemaining !== orig.qtyVisibleRemaining;
    lines.push({
      ...orig,
      qtyDamaged,
      qtyVisibleRemaining,
      damageLevel: level,
      lossSharePct,
      unitPriceInr,
      lossInr: Math.round(qtyDamaged * unitPriceInr * (lossSharePct / 100)),
      editedByMerchant: edited,
      aiOriginal: edited ? { qtyDamaged: orig.qtyDamaged, damageLevel: orig.damageLevel, qtyVisibleRemaining: orig.qtyVisibleRemaining } : undefined
    });
  });
  const removedCount = ai.lines.length - lines.length;
  const counted = lines.filter((l) => l.countsTowardDraft).reduce((sum, l) => sum + l.lossInr, 0);
  const cap = Number(policy?.coverageAmountInr) || Infinity;
  const merchantDraft = {
    lines,
    removedCount,
    draftLossInr: Math.min(counted, cap),
    unbaselinedLossInr: lines.filter((l) => !l.countsTowardDraft).reduce((sum, l) => sum + l.lossInr, 0),
    cappedAtSumInsured: counted > cap,
    flaggedCount: lines.filter((l) => l.needsHumanReview || (l.flags || []).length).length,
    savedAt: new Date().toISOString(),
    savedBy: user.id,
    decision: 'pending_insurer'
  };
  const fmt = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const updated = db.updateClaim(claim.id, {
    riskSignals: buildClaimRiskSignals(claim, policy, merchantDraft),
    merchantDraft,
    aiGuidance: `You confirmed a draft of ${lines.length} line${lines.length === 1 ? '' : 's'} worth about ${fmt(merchantDraft.draftLossInr)}${merchantDraft.flaggedCount ? `, with ${merchantDraft.flaggedCount} flagged for human review` : ''}. This is a draft for the partner insurer, who makes the final decision. The AI does not approve or reject claims.`
  });
  db.recordAudit({
    actorUserId: user.id,
    action: 'CLAIM_DRAFT_SAVED',
    resourceType: 'claim',
    resourceId: claim.id,
    details: { lines: lines.length, removed: removedCount, draftLossInr: merchantDraft.draftLossInr, flagged: merchantDraft.flaggedCount }
  });
  return res.json({ claim: updated, draft: merchantDraft });
});

// ==========================================
// 9. CONSENT & PAYMENTS (RAZORPAY TEST / SIMULATION)
// ==========================================
app.post('/api/consent', (req, res) => {
  const user = getEffectiveUser(req);
  const track = ['shop', 'family', 'moment'].includes(req.body.track) ? req.body.track : 'shop';
  const consentType = cleanString(req.body.consentType, 80) || `${track}_policy_purchase`;
  const exclusionsAcknowledged = Boolean(req.body.exclusionsAcknowledged);
  const dataSharingAgreed = Boolean(req.body.dataSharingAgreed);

  if (!exclusionsAcknowledged || !dataSharingAgreed) {
    return res.status(400).json({ error: 'Both explicit consent checkboxes must be ticked manually.' });
  }

  const record = db.addConsent({
    userId: user.id,
    track,
    consentType,
    exclusionsAcknowledged,
    dataSharingAgreed,
    language: cleanString(req.body.language, 10) || user.preferredLang || 'en',
    ipAddress: req.ip
  });

  db.recordAudit({
    actorUserId: user.id,
    action: 'DPDP_CONSENT_RECORDED',
    resourceType: 'consent_record',
    resourceId: record.id,
    details: { track, consentType }
  });

  return res.status(201).json({ consent: record });
});

app.post('/api/payments/create-order', async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const productId = cleanString(req.body.productId, 60);
    const product = db.getProductById(productId);
    if (!product) return res.status(404).json({ error: 'Insurance product not found.' });

    // Server-side premium calculation (never trust client price blindly)
    let amountInr = product.basePremiumInr;
    let serverMetadata = {};
    if (productId === 'prod_shop_ai') {
      const inv = db.state.inventoryRecords.find((r) => r.id === req.body.inventoryId);
      if (!inv) return res.status(400).json({ error: 'Scan your shop and save the stock list before buying AI-sized cover.' });
      if (user.role !== 'admin' && inv.userId !== user.id) {
        return res.status(403).json({ error: 'This stock list belongs to another account.' });
      }
      if (!inv.isUserVerified) {
        return res.status(400).json({ error: 'Please check the stock list and tap "Save & Verify Inventory" before paying.' });
      }
      if (!inv.items || inv.items.length === 0 || !inv.totalValuationInr) {
        return res.status(400).json({ error: 'The stock list is empty. Add your stock items before buying cover.' });
      }
      const invShop = db.getShops().find((sh) => sh.id === inv.shopId) || db.getShopByUserId(user.id) || db.getShops()[0];
      const check = salesCheckFor(inv.totalValuationInr, invShop);
      if (check.needsReview) {
        return res.status(400).json({ error: `This stock value needs a manual review before cover can be issued. ${check.message}` });
      }
      const cmp = buildShopCoverageComparison(inv.totalValuationInr);
      amountInr = cmp.aiSized.annualPremiumInr;
      // Sum insured and the dated stock proof come from the server, not the browser.
      serverMetadata = {
        sumInsuredInr: cmp.aiSized.sumInsuredInr,
        inventoryRecordId: inv.id,
        itemsCounted: inv.items.reduce((n, it) => n + Number(it.qty || 0), 0),
        stockLines: inv.items.length,
        verifiedValuationInr: inv.totalValuationInr,
        videoFingerprint: inv.videoFingerprint,
        stockProofDate: inv.updatedAt || inv.createdAt,
        scanMode: inv.analysisMode
      };
    }

    // Soundbox daily plan (shop products only): the merchant authorises a small
    // daily deduction from Soundbox collections instead of one lump sum. In this
    // demo the first day's deduction is paid now; later days are shown as a
    // schedule. No real money moves either way.
    const paymentPlan = req.body.paymentPlan === 'soundbox_daily' && product.track === 'shop' ? 'soundbox_daily' : 'annual';
    if (paymentPlan === 'soundbox_daily') {
      const annualPremiumInr = amountInr;
      const dailyDeductionInr = Math.ceil((annualPremiumInr / 365) * 100) / 100;
      serverMetadata = { ...serverMetadata, paymentPlan, annualPremiumInr, dailyDeductionInr, deductionDays: 365 };
      amountInr = Math.max(1, Math.ceil(dailyDeductionInr));
    } else {
      serverMetadata = { ...serverMetadata, paymentPlan, annualPremiumInr: amountInr };
    }

    const gatewayRes = await createGatewayOrder({
      amountInr,
      receipt: `rk_${productId}_${Date.now()}`,
      notes: { userId: user.id, productId }
    });

    const order = db.createPaymentOrder({
      userId: user.id,
      gateway: gatewayRes.gateway,
      gatewayOrderId: gatewayRes.gatewayOrderId,
      gatewayPaymentId: null,
      amountInr,
      productId,
      status: 'created',
      failureReason: null,
      metadata: { ...(req.body.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {}), ...serverMetadata }
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'PAYMENT_ORDER_CREATED',
      resourceType: 'payment_order',
      resourceId: order.id,
      details: { gateway: order.gateway, amountInr, productId }
    });

    return res.status(201).json({ order, gatewayMeta: gatewayRes });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unable to create payment order.' });
  }
});

app.post('/api/payments/verify', (req, res) => {
  const user = getEffectiveUser(req);
  const orderId = cleanString(req.body.orderId, 80);
  const paymentId = cleanString(req.body.paymentId, 80) || `pay_sim_${crypto.randomBytes(4).toString('hex')}`;
  const signature = cleanString(req.body.signature, 200);

  const order = db.getPaymentOrderById(orderId);
  if (!order) return res.status(404).json({ error: 'Payment order not found.' });
  if (user.role !== 'admin' && order.userId !== user.id) {
    return res.status(403).json({ error: 'This payment order belongs to another account.' });
  }
  if (order.status !== 'created') {
    return res.status(409).json({ error: `This payment was already ${order.status === 'failed' ? 'marked as failed' : 'completed'}. Start a new payment.` });
  }

  const sigCheck = verifyGatewaySignature({
    gateway: order.gateway,
    orderId: order.gatewayOrderId,
    paymentId,
    signature
  });

  if (!sigCheck.verified) {
    db.updatePaymentOrder(order.id, { status: 'failed', failureReason: 'Signature verification failed' });
    db.recordAudit({
      actorUserId: user.id,
      action: 'PAYMENT_VERIFICATION_FAILED',
      resourceType: 'payment_order',
      resourceId: order.id,
      severity: 'alert'
    });
    return res.status(400).json({ error: 'Payment signature verification failed. Policy NOT issued.' });
  }

  const partnerCheck = simulatePartnerIssuanceVerification({
    orderId: order.gatewayOrderId,
    productId: order.productId,
    amountInr: order.amountInr
  });

  if (!partnerCheck.partnerVerified) {
    db.updatePaymentOrder(order.id, { status: 'failed', failureReason: partnerCheck.note });
    return res.status(502).json({ error: partnerCheck.note });
  }

  db.updatePaymentOrder(order.id, {
    gatewayPaymentId: paymentId,
    status: 'verified_with_partner'
  });

  const product = db.getProductById(order.productId);
  const trackPrefix = product.track === 'shop' ? 'SH' : product.track === 'family' ? 'FM' : 'MO';
  const renewalDate = new Date(Date.now() + (product.track === 'moment' ? 1 : 365) * 86400000)
    .toISOString()
    .slice(0, 10);

  let coverageAmountInr = product.coverageAmountInr;
  if (product.id === 'prod_shop_ai' && order.metadata?.sumInsuredInr) {
    coverageAmountInr = clampNumber(order.metadata.sumInsuredInr, 100000, 10000000, product.coverageAmountInr);
  }

  const policy = db.createPolicy({
    policyNumber: `RK-${trackPrefix}-2612-${Math.floor(1000 + Math.random() * 9000)}`,
    userId: user.id,
    productId: product.id,
    track: product.track,
    title: product.name,
    insurerName: product.insurerName,
    coverageAmountInr,
    premiumAmountInr: Number(order.metadata?.annualPremiumInr) || order.amountInr,
    status: 'active',
    partnerVerificationRef: partnerCheck.partnerVerificationRef,
    renewalDate,
    metadata: {
      gateway: order.gateway,
      paymentId,
      ...order.metadata
    }
  });

  db.recordAudit({
    actorUserId: user.id,
    action: 'POLICY_ISSUED_AFTER_VERIFICATION',
    resourceType: 'policy',
    resourceId: policy.id,
    details: { policyNumber: policy.policyNumber, partnerVerificationRef: partnerCheck.partnerVerificationRef, gateway: order.gateway }
  });
  db.recordAudit({
    actorUserId: user.id,
    action: 'CUSTOMER_INSURANCE_APPROVED',
    resourceType: 'policy',
    resourceId: policy.id,
    details: {
      policyNumber: policy.policyNumber,
      productId: product.id,
      productTitle: product.name,
      track: product.track,
      premiumAmountInr: policy.premiumAmountInr,
      coverageAmountInr: policy.coverageAmountInr,
      paymentId,
      gateway: order.gateway
    }
  });

  return res.json({
    verified: true,
    partnerCheck,
    order: db.getPaymentOrderById(order.id),
    policy
  });
});

app.post('/api/payments/simulate-fail', (req, res) => {
  const user = getEffectiveUser(req);
  const orderId = cleanString(req.body.orderId, 80);
  const reason = cleanString(req.body.reason, 200) || 'UPI collect timed out / bank declined (Simulated failure)';
  const order = db.getPaymentOrderById(orderId);
  if (!order) return res.status(404).json({ error: 'Payment order not found.' });
  if (user.role !== 'admin' && order.userId !== user.id) {
    return res.status(403).json({ error: 'This payment order belongs to another account.' });
  }
  if (order.status !== 'created') {
    return res.status(409).json({ error: 'This payment is already finished. Start a new payment.' });
  }

  const updated = db.updatePaymentOrder(order.id, { status: 'failed', failureReason: reason });
  db.recordAudit({
    actorUserId: user.id,
    action: 'PAYMENT_FAILED',
    resourceType: 'payment_order',
    resourceId: order.id,
    severity: 'warning',
    details: { reason }
  });

  return res.json({ failed: true, order: updated, policyIssued: false });
});

app.get('/api/payments/history', (req, res) => {
  const user = getEffectiveUser(req);
  res.json({ payments: db.getPaymentsForUser(user) });
});

// ==========================================
// 10. ADMIN DASHBOARD (RBAC ENFORCED)
// ==========================================
app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db.getUsers().map(safeUser);
  const shops = db.getShops();
  const policies = db.state.policies;
  const claims = db.state.claims;
  const recommendations = db.state.aiRecommendations;
  const payments = db.state.paymentOrders;
  const alerts = db.state.auditLogs.filter((l) => l.severity === 'alert' || l.severity === 'warning');

  const totalPremiumInr = policies.reduce((s, p) => s + Number(p.premiumAmountInr || 0), 0);
  const recStats = {
    total: recommendations.length,
    offered: recommendations.filter((r) => r.decision === 'offered').length,
    silent: recommendations.filter((r) => r.decision === 'silent').length,
    suppressed: recommendations.filter((r) => r.decision === 'suppressed').length,
    accepted: recommendations.filter((r) => r.userAction === 'accepted').length
  };

  const auditLogs = db.state.auditLogs.slice(0, 40).map((entry) => {
    const actor = entry.actorUserId ? db.getUserById(entry.actorUserId) : null;
    return {
      ...entry,
      actorName: actor?.fullName || null,
      actorEmail: actor?.email || null
    };
  });

  res.json({
    metrics: {
      usersCount: users.length,
      merchantsCount: shops.length,
      verifiedShopsCount: shops.filter((s) => s.pospVerified).length,
      policiesCount: policies.length,
      totalPremiumInr,
      claimsCount: claims.length,
      alertsCount: alerts.length,
      consentsCount: db.state.consentRecords.length
    },
    recStats,
    users,
    shops,
    policies,
    claims,
    payments,
    alerts,
    auditLogs
  });
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const target = db.getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const patch = {};
  if (typeof req.body.isActive === 'boolean') patch.isActive = req.body.isActive;
  if (['customer', 'merchant', 'admin'].includes(req.body.role)) patch.role = req.body.role;

  const updated = db.updateUser(target.id, patch);
  db.recordAudit({
    actorUserId: req.user.id,
    action: 'ADMIN_USER_UPDATED',
    resourceType: 'user',
    resourceId: target.id,
    severity: 'info',
    details: patch
  });
  return res.json({ user: safeUser(updated) });
});

app.post('/api/admin/shops/:id/verify', requireAuth, requireRole('admin'), (req, res) => {
  const shop = db.getShopById(req.params.id);
  if (!shop) return res.status(404).json({ error: 'Shop profile not found.' });
  const pospVerified = typeof req.body.pospVerified === 'boolean' ? req.body.pospVerified : !shop.pospVerified;
  const updated = db.updateShop(shop.id, { pospVerified });

  db.recordAudit({
    actorUserId: req.user.id,
    action: pospVerified ? 'POSP_SHOP_VERIFIED' : 'POSP_SHOP_REVOKED',
    resourceType: 'shop_profile',
    resourceId: shop.id,
    severity: 'info',
    details: { shopName: shop.shopName, pospCertificateId: shop.pospCertificateId }
  });

  return res.json({ shop: updated });
});

app.patch('/api/admin/claims/:id/decision', requireAuth, requireRole('admin'), (req, res) => {
  const claim = db.getClaimById(req.params.id);
  if (!claim) return res.status(404).json({ error: 'Claim not found.' });

  const decision = cleanString(req.body?.decision, 20).toLowerCase();
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be approved or rejected.' });
  }
  if (claim.status !== 'under_insurer_review' || claim.missingDocuments?.length) {
    return res.status(409).json({ error: 'Only claims with a complete checklist awaiting insurer review can receive a decision.' });
  }

  const note = cleanString(req.body?.note, 500);
  if (note.length < 5) {
    return res.status(400).json({ error: 'Add a decision note of at least 5 characters.' });
  }

  const decidedAt = new Date().toISOString();
  const updatedClaim = db.updateClaim(claim.id, {
    status: decision,
    decisionNote: note,
    decisionAt: decidedAt,
    decisionByUserId: req.user.id,
    aiGuidance: decision === 'approved'
      ? `Admin recorded this demo claim as approved. Note: ${note} This is not a real insurer decision or confirmation of payment.`
      : `Admin recorded this demo claim as rejected. Note: ${note} This is not a real insurer decision. Contact the insurer for clarification or appeal options.`
  });

  db.recordAudit({
    actorUserId: req.user.id,
    action: decision === 'approved' ? 'CLAIM_APPROVED_BY_ADMIN' : 'CLAIM_REJECTED_BY_ADMIN',
    resourceType: 'claim',
    resourceId: claim.id,
    details: { claimNumber: claim.claimNumber, note }
  });

  return res.json({ claim: updatedClaim });
});

// Static frontend files
app.use(express.static(path.join(__dirname), {
  extensions: ['html']
}));

// Error handler (including multer file size/type errors)
app.use((err, _req, res, _next) => {
  const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  res.status(status).json({ error: err.message || 'Unexpected server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Paytm Kavach server running at http://localhost:${PORT}`);
    console.log(`AI Mode: ${getAiStatus().modeLabel}`);
    console.log(`Database: ${db.isSupabaseConfigured() ? 'Supabase' : 'Local JSON Store'}`);
    console.log(`Payments: ${getPaymentGatewayStatus().label}`);
  });
}

module.exports = { app, db, suggestFamilyCover, buildClaimRiskSignals, summarizeSales, buildRescanReminder, assessStockAgainstSales, buildShopCoverageComparison, getShopPricingConfig };
