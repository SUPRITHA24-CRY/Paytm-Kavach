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
  extractClaimDocument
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
      imgSrc: ["'self'", 'data:', 'blob:'],
      mediaSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'https://api.razorpay.com']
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
  const role = ['customer', 'merchant'].includes(req.body.role) ? req.body.role : 'customer';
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
    shop
  });
});

// ==========================================
// 4. MODULE 1: AI SHOP INSURANCE
// ==========================================
app.get('/api/shop/overview', (req, res) => {
  const user = getEffectiveUser(req);
  const shop = db.getShopByUserId(user.id) || db.getShops()[0];
  const latestInventory = db.getLatestInventory(shop.userId);
  const products = db.getProducts('shop');
  res.json({ shop, latestInventory, products });
});

app.post('/api/shop/analyze-media', uploadMedia.single('media'), async (req, res) => {
  try {
    const user = getEffectiveUser(req);
    const shop = db.getShopByUserId(user.id) || db.getShops()[0];
    const isSample = req.body?.sample === 'true' || req.body?.sample === true;
    const previewFrameBase64 = cleanString(req.body?.previewFrameBase64 || '', 2_500_000);

    if (!isSample && !req.file) {
      return res.status(400).json({ error: 'Please upload a shop image/video or choose sample media.' });
    }

    const fileBuffer = req.file ? req.file.buffer : Buffer.from('sample-shop-walkthrough-v2');
    const mimeType = req.file ? req.file.mimetype : 'video/mp4';
    const filename = req.file ? sanitizeFilename(req.file.originalname) : 'sample-shop-walkthrough.mp4';
    const fingerprint = sha256Short(fileBuffer);

    const analysis = await analyzeShopMedia({
      fileBuffer,
      mimeType,
      filename,
      shopName: shop.shopName,
      previewFrameBase64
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
      videoFingerprint: fingerprint
    });

    db.recordAudit({
      actorUserId: user.id,
      action: 'SHOP_MEDIA_ANALYZED',
      resourceType: 'inventory_record',
      resourceId: record.id,
      details: { mode: analysis.mode, filename, itemCount: analysis.items.length }
    });

    const comparison = buildShopCoverageComparison(record.totalValuationInr);
    return res.json({
      record,
      disclaimer: analysis.disclaimer,
      notes: analysis.notes,
      comparison
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to process shop media.' });
  }
});

app.put('/api/shop/inventory/:id', (req, res) => {
  const user = getEffectiveUser(req);
  const existing = db.state.inventoryRecords.find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ error: 'Inventory record not found.' });

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  if (rawItems.length === 0) return res.status(400).json({ error: 'Inventory must contain at least one item.' });

  const items = rawItems.slice(0, 50).map((it, idx) => {
    const qty = clampNumber(it.qty, 0, 100000, 1);
    const unitPriceInr = clampNumber(it.unitPriceInr, 0, 10000000, 0);
    return {
      id: cleanString(it.id, 40) || `itm_edit_${idx + 1}`,
      name: cleanString(it.name, 80) || 'Unnamed Stock Item',
      category: cleanString(it.category, 40) || 'Other',
      qty,
      unitPriceInr,
      totalInr: Math.round(qty * unitPriceInr),
      confidence: clampNumber(it.confidence, 0, 1, 1)
    };
  });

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

  return res.json({
    record: updated,
    comparison: buildShopCoverageComparison(totalValuationInr)
  });
});

function buildShopCoverageComparison(totalValuationInr) {
  const roundedSum = Math.max(100000, Math.ceil(totalValuationInr / 50000) * 50000);
  const aiPremium = Math.max(999, Math.round(roundedSum * 0.0037));
  const fixedSum = 200000;
  const fixedPremium = 999;
  const gapInr = Math.max(0, totalValuationInr - fixedSum);

  return {
    totalValuationInr,
    aiSized: {
      productId: 'prod_shop_ai',
      name: 'Raksha Dukandar AI-Sized Cover',
      sumInsuredInr: roundedSum,
      annualPremiumInr: aiPremium,
      dailyCostInr: Number((aiPremium / 365).toFixed(1)),
      coverageRatioPct: totalValuationInr > 0 ? Math.min(100, Math.round((roundedSum / totalValuationInr) * 100)) : 100
    },
    fixedPlan: {
      productId: 'prod_shop_fixed',
      name: 'Raksha Dukandar Fixed Starter Plan',
      sumInsuredInr: fixedSum,
      annualPremiumInr: fixedPremium,
      dailyCostInr: Number((fixedPremium / 365).toFixed(1)),
      underinsuredGapInr: gapInr
    },
    exclusions: [
      'Theft without forced/violent entry is not covered.',
      'Stock stored outside the registered shop premises is excluded.',
      'Unverified AI estimates must be confirmed by merchant before policy binding.'
    ]
  };
}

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

  const products = db.getProducts();
  const userPolicies = db.getPoliciesForUser(user);
  const reply = await answerFamilyQuestion({ question, lang, policyText, products, userPolicies });

  db.recordAudit({
    actorUserId: user.id,
    action: 'FAMILY_AI_QUESTION_ANSWERED',
    resourceType: 'ai_assistant',
    details: { lang, mode: reply.mode, flagWaitingPeriod: reply.flagWaitingPeriod }
  });

  return res.json(reply);
}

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

    db.recordAudit({
      actorUserId: user.id,
      action: 'POLICY_PDF_ANALYZED',
      resourceType: 'policy_document',
      details: { filename, characterCount: analysis.characterCount }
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
      suggestedProductId: 'prod_moment_transit',
      safeguardTriggered: null,
      explanation: `High-value electronics purchase (₹${amountInr}). Screen/accidental damage micro-cover is relevant and shown as an optional unticked choice.`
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
    aiGuidance: `Claim started for ${policy.policyNumber}. Please upload the ${requiredDocs.length} required documents below. Note: Raksha AI assists with document completeness only; the partner insurer makes all approval or payout decisions.`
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
    const policy = db.getPolicyById(claim.policyId);
    const product = db.getProductById(policy?.productId);
    const required = product?.requiredClaimDocs || [];
    const uploadedTypes = new Set([...claim.documents.map((d) => d.documentType.toLowerCase()), documentType.toLowerCase()]);
    const missing = required.filter((reqDoc) => {
      const low = reqDoc.toLowerCase();
      return ![...uploadedTypes].some((u) => low.includes(u) || u.includes(low.split(' ')[0]));
    });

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
    if (productId === 'prod_shop_ai' && req.body.inventoryId) {
      const inv = db.state.inventoryRecords.find((r) => r.id === req.body.inventoryId);
      if (inv) {
        const cmp = buildShopCoverageComparison(inv.totalValuationInr);
        amountInr = cmp.aiSized.annualPremiumInr;
      }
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
      metadata: req.body.metadata || {}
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
    premiumAmountInr: order.amountInr,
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
    auditLogs: db.state.auditLogs.slice(0, 40)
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
    console.log(`Paytm Raksha server running at http://localhost:${PORT}`);
    console.log(`AI Mode: ${getAiStatus().modeLabel}`);
    console.log(`Database: ${db.isSupabaseConfigured() ? 'Supabase' : 'Local JSON Store'}`);
    console.log(`Payments: ${getPaymentGatewayStatus().label}`);
  });
}

module.exports = { app, db };
