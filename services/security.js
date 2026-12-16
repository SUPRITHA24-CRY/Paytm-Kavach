const crypto = require('node:crypto');
const path = require('node:path');

const RUNTIME_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

const USING_EPHEMERAL_SECRET = !(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16);

function hashPassword(password, existingSalt) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function signToken(payload, ttlSeconds = 60 * 60 * 24) {
  const body = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', RUNTIME_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', RUNTIME_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function cleanString(val, maxLen = 500) {
  if (val == null) return '';
  return String(val).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen);
}

function clampNumber(val, min = 0, max = 1e9, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'upload'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

function sha256Short(input) {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

function extractTokenFromReq(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)raksha_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function attachUser(db) {
  return (req, _res, next) => {
    const token = extractTokenFromReq(req);
    const decoded = verifyToken(token);
    if (decoded && decoded.userId) {
      const user = db.getUserById(decoded.userId);
      if (user && user.isActive) {
        req.user = user;
      }
    }
    next();
  };
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Requires role: ${roles.join(' or ')}.`,
        currentRole: req.user.role
      });
    }
    return next();
  };
}

module.exports = {
  USING_EPHEMERAL_SECRET,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  cleanString,
  clampNumber,
  isValidEmail,
  sanitizeFilename,
  sha256Short,
  attachUser,
  requireAuth,
  requireRole
};
