const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { createInitialSeed, generateSoundboxSales } = require('../data/seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

class RakshaDatabase {
  constructor() {
    this.supabase = null;
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET || 'raksha-documents';
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      this.supabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false } }
      );
    }
    this.state = this._loadOrSeed();
  }

  isSupabaseConfigured() {
    return Boolean(this.supabase);
  }

  _loadOrSeed() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      try {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.insuranceProducts)) {
          return this._backfill(parsed);
        }
      } catch {
        // Re-seed if store.json is corrupted
      }
    }
    const seed = createInitialSeed();
    this._writeState(seed);
    return seed;
  }

  // Older store.json files predate newer collections: add them without touching existing data.
  _backfill(state) {
    let changed = false;
    if (!Array.isArray(state.soundboxSales)) {
      state.soundboxSales = (state.shopProfiles || []).flatMap((sh) => generateSoundboxSales(sh));
      changed = true;
    }
    if (!Array.isArray(state.familyMembers)) { state.familyMembers = []; changed = true; }
    const seedAll = createInitialSeed();
    const phoneTx = seedAll.transactions.find((t) => t.id === 'tx_phone_05');
    if (phoneTx && Array.isArray(state.transactions) && !state.transactions.find((t) => t.id === phoneTx.id)) {
      state.transactions.unshift(phoneTx);
      changed = true;
    }
    const seedProducts = seedAll.insuranceProducts;
    seedProducts.forEach((p) => {
      if (!state.insuranceProducts.find((x) => x.id === p.id)) { state.insuranceProducts.push(p); changed = true; }
    });
    if (changed) fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
    return state;
  }

  getSalesForShop(shopId) {
    let rows = (this.state.soundboxSales || []).filter((r) => r.shopId === shopId);
    if (!rows.length) {
      const shop = this.getShopById(shopId);
      if (shop) {
        rows = generateSoundboxSales(shop);
        this.state.soundboxSales = [...(this.state.soundboxSales || []), ...rows];
        this.save();
      }
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }

  getFamilyMembers(userId) {
    return (this.state.familyMembers || []).filter((m) => m.userId === userId);
  }
  addFamilyMember(member) {
    if (!Array.isArray(this.state.familyMembers)) this.state.familyMembers = [];
    const rec = { id: this.uid('fam'), createdAt: new Date().toISOString(), ...member };
    this.state.familyMembers.push(rec);
    this.save();
    return rec;
  }
  removeFamilyMember(userId, id) {
    const before = (this.state.familyMembers || []).length;
    this.state.familyMembers = (this.state.familyMembers || []).filter((m) => !(m.userId === userId && m.id === id));
    this.save();
    return before !== this.state.familyMembers.length;
  }

  _writeState(nextState) {
    this.state = nextState;
    fs.writeFileSync(STORE_PATH, JSON.stringify(this.state, null, 2), 'utf8');
  }

  save() {
    fs.writeFileSync(STORE_PATH, JSON.stringify(this.state, null, 2), 'utf8');
  }

  async syncSupabaseRow(table, row) {
    if (!this.supabase) return { synced: false, mode: 'local_json' };
    try {
      const { error } = await this.supabase.from(table).upsert(row);
      if (error) return { synced: false, error: error.message };
      return { synced: true, mode: 'supabase' };
    } catch (err) {
      return { synced: false, error: err.message };
    }
  }

  async uploadFileToStorage(storagePath, buffer, contentType) {
    if (!this.supabase) return { stored: 'local', path: storagePath };
    try {
      const { error } = await this.supabase.storage
        .from(this.bucket)
        .upload(storagePath, buffer, { contentType, upsert: true });
      if (error) return { stored: 'local', path: storagePath, warning: error.message };
      return { stored: 'supabase_storage', path: `${this.bucket}/${storagePath}` };
    } catch (err) {
      return { stored: 'local', path: storagePath, warning: err.message };
    }
  }

  async deleteFileFromStorage(storagePath) {
    if (!this.supabase) return;
    const { error } = await this.supabase.storage.from(this.bucket).remove([storagePath]);
    if (error) throw new Error(`Unable to remove uploaded file from storage: ${error.message}`);
  }

  uid(prefix) {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }

  // Users
  getUsers() {
    return this.state.users;
  }
  getUserById(id) {
    return this.state.users.find((u) => u.id === id) || null;
  }
  getUserByEmail(email) {
    const target = String(email || '').trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === target) || null;
  }
  getUserByIdentifier(identifier) {
    const raw = String(identifier || '').trim().toLowerCase();
    if (!raw) return null;
    if (raw.includes('@')) return this.getUserByEmail(raw);
    const digits = raw.replace(/\D/g, '').slice(-10);
    if (!digits) return null;
    return this.state.users.find((u) => String(u.phone || '').replace(/\D/g, '').slice(-10) === digits) || null;
  }
  createUser(user) {
    const record = { id: this.uid('usr'), createdAt: new Date().toISOString(), isActive: true, ...user };
    this.state.users.push(record);
    this.save();
    return record;
  }
  updateUser(id, patch) {
    const user = this.getUserById(id);
    if (!user) return null;
    Object.assign(user, patch);
    this.save();
    return user;
  }

  // Shops
  getShops() {
    return this.state.shopProfiles;
  }
  getShopByUserId(userId) {
    return this.state.shopProfiles.find((s) => s.userId === userId) || null;
  }
  getShopById(id) {
    return this.state.shopProfiles.find((s) => s.id === id) || null;
  }
  updateShop(id, patch) {
    const shop = this.getShopById(id);
    if (!shop) return null;
    Object.assign(shop, patch);
    this.save();
    return shop;
  }

  // Products
  getProducts(track) {
    return track
      ? this.state.insuranceProducts.filter((p) => p.track === track && p.active)
      : this.state.insuranceProducts.filter((p) => p.active);
  }
  getProductById(id) {
    return this.state.insuranceProducts.find((p) => p.id === id) || null;
  }

  // Policies
  getPoliciesForUser(user) {
    if (!user) return [];
    if (user.role === 'admin') return this.state.policies;
    return this.state.policies.filter((p) => p.userId === user.id);
  }
  getPolicyById(id) {
    return this.state.policies.find((p) => p.id === id) || null;
  }
  createPolicy(policy) {
    const record = { id: this.uid('pol'), issuedAt: new Date().toISOString(), ...policy };
    this.state.policies.unshift(record);
    this.save();
    return record;
  }

  // Inventory
  getInventoryForUser(userId) {
    return this.state.inventoryRecords.filter((r) => r.userId === userId);
  }
  getLatestInventory(userId) {
    const list = this.getInventoryForUser(userId);
    return list[0] || null;
  }
  getInventoryById(id) {
    return this.state.inventoryRecords.find((r) => r.id === id) || null;
  }
  upsertInventory(record) {
    const idx = record.id ? this.state.inventoryRecords.findIndex((r) => r.id === record.id) : -1;
    if (idx >= 0) {
      this.state.inventoryRecords[idx] = {
        ...this.state.inventoryRecords[idx],
        ...record,
        updatedAt: new Date().toISOString()
      };
      this.save();
      return this.state.inventoryRecords[idx];
    }
    const created = {
      id: this.uid('inv'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...record
    };
    this.state.inventoryRecords.unshift(created);
    this.save();
    return created;
  }

  // Transactions & Recommendations
  getTransactionsForUser(userId) {
    return this.state.transactions.filter((t) => !userId || t.userId === userId);
  }
  createTransaction(tx) {
    const record = { id: this.uid('tx'), occurredAt: new Date().toISOString(), ...tx };
    this.state.transactions.unshift(record);
    this.save();
    return record;
  }
  getRecommendationsForUser(userId) {
    return this.state.aiRecommendations.filter((r) => !userId || r.userId === userId);
  }
  createRecommendation(rec) {
    const record = { id: this.uid('rec'), createdAt: new Date().toISOString(), ...rec };
    this.state.aiRecommendations.unshift(record);
    this.save();
    return record;
  }
  getMomentPreferences(userId) {
    if (!this.state.momentPreferences[userId]) {
      this.state.momentPreferences[userId] = {
        enabled: true,
        maxOffersPerWeek: 2,
        offersShownThisWeek: 0,
        ignoredStreak: 0,
        suppressMedicalDistress: true,
        categoriesEnabled: ['intercity_travel', 'electronics', 'two_wheeler_long_trip']
      };
      this.save();
    }
    return this.state.momentPreferences[userId];
  }
  updateMomentPreferences(userId, patch) {
    const prefs = this.getMomentPreferences(userId);
    Object.assign(prefs, patch);
    this.save();
    return prefs;
  }

  // Claims & Documents
  getClaimsForUser(user) {
    if (!user) return [];
    const list = user.role === 'admin'
      ? this.state.claims
      : this.state.claims.filter((c) => c.userId === user.id);
    return list.map((c) => ({
      ...c,
      documents: this.state.claimDocuments.filter((d) => d.claimId === c.id)
    }));
  }
  getClaimById(id) {
    const claim = this.state.claims.find((c) => c.id === id);
    if (!claim) return null;
    return {
      ...claim,
      documents: this.state.claimDocuments.filter((d) => d.claimId === claim.id)
    };
  }
  createClaim(claim) {
    const record = {
      id: this.uid('clm'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...claim
    };
    this.state.claims.unshift(record);
    this.save();
    return { ...record, documents: [] };
  }
  updateClaim(id, patch) {
    const idx = this.state.claims.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    this.state.claims[idx] = {
      ...this.state.claims[idx],
      ...patch,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.getClaimById(id);
  }
  addClaimDocument(doc) {
    const record = { id: this.uid('cdoc'), uploadedAt: new Date().toISOString(), ...doc };
    this.state.claimDocuments.push(record);
    this.save();
    return record;
  }
  removeClaimDocument(claimId, documentId) {
    const index = this.state.claimDocuments.findIndex((doc) => doc.id === documentId && doc.claimId === claimId);
    if (index < 0) return null;
    const [document] = this.state.claimDocuments.splice(index, 1);
    this.save();
    return document;
  }

  // Consent
  addConsent(consent) {
    const record = { id: this.uid('con'), recordedAt: new Date().toISOString(), ...consent };
    this.state.consentRecords.unshift(record);
    this.save();
    return record;
  }

  // Payments
  createPaymentOrder(order) {
    const record = { id: this.uid('pay'), createdAt: new Date().toISOString(), ...order };
    this.state.paymentOrders.unshift(record);
    this.save();
    return record;
  }
  getPaymentOrderById(id) {
    return this.state.paymentOrders.find((p) => p.id === id || p.gatewayOrderId === id) || null;
  }
  updatePaymentOrder(id, patch) {
    const order = this.getPaymentOrderById(id);
    if (!order) return null;
    Object.assign(order, patch);
    this.save();
    return order;
  }
  getPaymentsForUser(user) {
    if (!user) return [];
    if (user.role === 'admin') return this.state.paymentOrders;
    return this.state.paymentOrders.filter((p) => p.userId === user.id);
  }

  // Audit Logs
  recordAudit({ actorUserId = null, action, resourceType, resourceId = null, severity = 'info', details = {} }) {
    const entry = {
      id: this.uid('aud'),
      actorUserId,
      action,
      resourceType,
      resourceId,
      severity,
      details,
      createdAt: new Date().toISOString()
    };
    this.state.auditLogs.unshift(entry);
    if (this.state.auditLogs.length > 500) this.state.auditLogs.length = 500;
    this.save();
    return entry;
  }
}

module.exports = { RakshaDatabase };
