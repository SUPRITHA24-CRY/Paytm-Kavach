window.RakshaDashboard = (() => {
  const { get, esc, inr, toast } = window.RakshaApi;

  async function render(root, app) {
    const { t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    root.innerHTML = '<div class="card">Loading Paytm Raksha Home…</div>';
    try {
      const data = await get('/api/dashboard');
      const s = data.summary;
      const upiHandle = `${data.user.fullName.split(' ')[0].toLowerCase()}@okpaytm`;

      root.innerHTML = `
        <!-- Payment-App Top Hero Strip -->
        <div class="card hero" style="margin-bottom:18px;padding:22px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap">
            <div>
              <span class="upi-chip">UPI ID: ${esc(upiHandle)} · ${esc(data.user.role.toUpperCase())}</span>
              <h1 style="margin:10px 0 4px;font-size:clamp(22px,3vw,30px)">${esc(t(lang, 'dashGreeting'))}, ${esc(data.user.fullName)}</h1>
              <p style="margin:0;max-width:60ch">${esc(t(lang, 'dashSub'))}</p>
            </div>
            <div style="text-align:right">
              <div class="kpi-label">${esc(t(lang, 'kpiCover'))}</div>
              <div class="kpi-value" style="margin:2px 0">${inr(s.totalCoverageInr)}</div>
              <div class="mute" style="font-size:12px">${s.activePoliciesCount} ${esc(t(lang, 'kpiPolicies'))} · ${inr(s.annualPremiumInr)}/yr</div>
            </div>
          </div>

          <div class="quick-pay-strip">
            <button type="button" class="quick-pay-btn" data-nav="shop">
              <span class="quick-pay-ic">📷</span>
              <span>${esc(t(lang, 'scanShopBtn'))}</span>
            </button>
            <button type="button" class="quick-pay-btn" data-nav="moment">
              <span class="quick-pay-ic">⚡</span>
              <span>Pay & Context AI</span>
            </button>
            <button type="button" class="quick-pay-btn" data-nav="family">
              <span class="quick-pay-ic">🛡️</span>
              <span>${esc(t(lang, 'askFamilyBtn'))}</span>
            </button>
            <button type="button" class="quick-pay-btn" data-nav="wallet">
              <span class="quick-pay-ic">💳</span>
              <span>${esc(t(lang, 'nav.wallet'))}</span>
            </button>
          </div>
        </div>

        <!-- Payment & Insurance Services Grid -->
        <div class="card" style="margin-bottom:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h3 style="margin:0">Insurance & Payment Services</h3>
            <span class="badge cyan">Paytm Raksha Suite</span>
          </div>
          <div class="service-grid">
            <button type="button" class="service-tile" data-nav="shop">
              <span class="service-icon" style="background:linear-gradient(135deg,#06265a,#00baf2)">🏪</span>
              <strong>Shop Stock Cover</strong>
              <span class="mute" style="font-size:12px">AI video/photo stock scan</span>
            </button>
            <button type="button" class="service-tile" data-nav="family">
              <span class="service-icon" style="background:linear-gradient(135deg,#065f46,#10b981)">👨‍👩‍👧</span>
              <strong>Family Shield</strong>
              <span class="mute" style="font-size:12px">EN/HI/KN AI & PDF check</span>
            </button>
            <button type="button" class="service-tile" data-nav="moment">
              <span class="service-icon" style="background:linear-gradient(135deg,#0369a1,#38bdf8)">🚌</span>
              <strong>Trip & Moment Cover</strong>
              <span class="mute" style="font-size:12px">₹9 checkout safeguard</span>
            </button>
            <button type="button" class="service-tile" data-nav="claims">
              <span class="service-icon" style="background:linear-gradient(135deg,#b45309,#f59e0b)">📄</span>
              <strong>${esc(t(lang, 'startClaimBtn'))}</strong>
              <span class="mute" style="font-size:12px">${s.openClaimsCount} active claim(s)</span>
            </button>
            <button type="button" class="service-tile" data-nav="wallet">
              <span class="service-icon" style="background:linear-gradient(135deg,#4338ca,#6366f1)">🪪</span>
              <strong>Policy Wallet</strong>
              <span class="mute" style="font-size:12px">Download summaries & renewals</span>
            </button>
            <button type="button" class="service-tile" data-open-drawer="1">
              <span class="service-icon" style="background:linear-gradient(135deg,#0f766e,#14b8a6)">💬</span>
              <strong>${esc(t(lang, 'fab'))}</strong>
              <span class="mute" style="font-size:12px">Instant policy Q&A</span>
            </button>
            <button type="button" class="service-tile" data-presenter="1">
              <span class="service-icon" style="background:linear-gradient(135deg,#1e293b,#475569)">📱</span>
              <strong>${esc(t(lang, 'presenterMode'))}</strong>
              <span class="mute" style="font-size:12px">Phone simulator walkthrough</span>
            </button>
            <button type="button" class="service-tile" data-nav="admin">
              <span class="service-icon" style="background:linear-gradient(135deg,#7c2d12,#ea580c)">🔐</span>
              <strong>${esc(t(lang, 'nav.admin'))}</strong>
              <span class="mute" style="font-size:12px">POSP & compliance audit</span>
            </button>
          </div>
        </div>

        <div class="grid grid-asymmetric" style="margin-bottom:18px">
          <!-- Passbook / Payment History Feed -->
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <h3 style="margin:0">Passbook & Recent Payments</h3>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="moment">Evaluate New Payment</button>
            </div>
            ${data.recentTransactions.map((tx) => {
              const color = tx.category === 'medical_emergency' ? '#c2410c'
                : tx.category === 'intercity_travel' ? '#0060b0'
                : '#0a8f5a';
              const tag = tx.category === 'medical_emergency' ? 'Distress Protected'
                : tx.category === 'intercity_travel' ? 'Offer Eligible'
                : 'AI Silent';
              const tagCls = tx.category === 'medical_emergency' ? 'danger'
                : tx.category === 'intercity_travel' ? 'ok'
                : '';
              return `
                <div class="tx-passbook-row">
                  <div style="display:flex;align-items:center;gap:12px">
                    <span class="tx-avatar" style="background:${color}">${esc(tx.merchantOrTitle.slice(0, 2).toUpperCase())}</span>
                    <div>
                      <strong>${esc(tx.merchantOrTitle)}</strong>
                      <div class="mute" style="font-size:12px">${esc(tx.category)} · <span class="badge ${tagCls}" style="padding:1px 7px;font-size:10.5px">${tag}</span></div>
                    </div>
                  </div>
                  <strong style="color:var(--navy)">-${inr(tx.amountInr)}</strong>
                </div>
              `;
            }).join('')}
          </div>

          <div class="grid" style="align-content:start">
            <div class="card">
              <h3>${esc(t(lang, 'activePoliciesTitle'))}</h3>
              ${data.activePolicies.length ? data.activePolicies.map((pol) => `
                <div class="row-kv">
                  <div>
                    <strong>${esc(pol.title)}</strong>
                    <div class="mute" style="font-size:12px">${esc(pol.policyNumber)} · Renews ${esc(pol.renewalDate)}</div>
                  </div>
                  <div style="text-align:right">
                    <strong>${inr(pol.coverageAmountInr)}</strong>
                    <div class="mute" style="font-size:12px">${inr(pol.premiumAmountInr)}/yr</div>
                  </div>
                </div>
              `).join('') : '<p class="mute">No active policies yet.</p>'}
              <button type="button" class="btn btn-secondary btn-sm" style="width:100%;margin-top:10px" data-nav="wallet">Open Wallet & Policy PDFs</button>
            </div>

            <div class="card">
              <h3>Protection & Safeguard Activity</h3>
              ${renderSvgBarChart(s)}
            </div>
          </div>
        </div>
      `;

      root.querySelectorAll('[data-nav]').forEach((el) => {
        el.addEventListener('click', () => app.navigate(el.dataset.nav));
      });
      root.querySelectorAll('[data-open-drawer]').forEach((el) => {
        el.addEventListener('click', () => app.toggleDrawer(true));
      });
      root.querySelectorAll('[data-presenter]').forEach((el) => {
        el.addEventListener('click', () => {
          app.presenterMode = true;
          app.syncHeader();
          app.renderRoute();
        });
      });
    } catch (err) {
      toast(err.message, 'error');
      root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
    }
  }

  function renderSvgBarChart(summary) {
    const items = [
      { label: 'Active Policies', val: Math.max(1, summary.activePoliciesCount), max: 5, color: '#00baf2', display: `${summary.activePoliciesCount} active` },
      { label: 'Moments Evaluated', val: Math.max(1, summary.offersEvaluated), max: 10, color: '#0a3c85', display: `${summary.offersEvaluated} tx` },
      { label: 'Safeguard Suppressed', val: summary.offersSuppressed, max: 5, color: '#c2410c', display: `${summary.offersSuppressed} protected` },
      { label: 'Open Claims', val: summary.openClaimsCount, max: 5, color: '#0a8f5a', display: `${summary.openClaimsCount} open` }
    ];
    return `
      <div style="display:grid;gap:10px;margin-top:8px">
        ${items.map((it) => `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
              <strong>${esc(it.label)}</strong>
              <span class="mute">${esc(it.display)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, (it.val / it.max) * 100)}%;background:${it.color}"></div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return { render };
})();
