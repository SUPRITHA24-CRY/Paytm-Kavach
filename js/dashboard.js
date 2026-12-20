window.RakshaDashboard = (() => {
  const { get, post, esc, inr, toast } = window.RakshaApi;

  // Smart nudges from recent payments. Optional, never pre-ticked; the two
  // consent boxes must be ticked by hand before the buy button works.
  async function loadNudges(app) {
    const box = document.getElementById('dashNudges');
    if (!box) return;
    try {
      const { nudges, note } = await get('/api/moment/nudges');
      if (!nudges.length) { box.innerHTML = ''; return; }
      box.innerHTML = `
        <div class="card nudge-card" style="margin-bottom:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <h3 style="margin:0">Smart suggestion</h3><span class="badge cyan">Optional</span>
          </div>
          ${nudges.map((n, i) => `
            <div class="nudge" data-nudge="${i}">
              <div><strong>You paid ${inr(n.amountInr)} to ${esc(n.paidTo)}.</strong> Protect it with <b>${esc(n.productName)}</b> for ${inr(n.premiumInr)} (cover up to ${inr(n.coverageAmountInr)}).
                <div class="mute" style="font-size:12px">${esc(n.why)}</div>
                <label class="check-row" style="font-size:12px"><input type="checkbox" data-nc1> I have read the exclusions.</label>
                <label class="check-row" style="font-size:12px"><input type="checkbox" data-nc2> I consent to share purchase details with the insurer.</label>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-acc btn-sm" data-nudge-buy disabled>Protect for ${inr(n.premiumInr)}</button>
                <button type="button" class="btn btn-secondary btn-sm" data-nudge-hide>Not now</button>
              </div>
            </div>`).join('')}
          <div class="mute" style="font-size:11.5px;margin-top:6px">${esc(note)}</div>
        </div>`;
      box.querySelectorAll('[data-nudge]').forEach((row) => {
        const n = nudges[Number(row.dataset.nudge)];
        const buy = row.querySelector('[data-nudge-buy]');
        const sync = () => { buy.disabled = !(row.querySelector('[data-nc1]').checked && row.querySelector('[data-nc2]').checked); };
        row.querySelectorAll('input[type=checkbox]').forEach((c) => c.addEventListener('change', sync));
        row.querySelector('[data-nudge-hide]').addEventListener('click', () => { row.remove(); if (!box.querySelector('[data-nudge]')) box.innerHTML = ''; });
        buy.addEventListener('click', async () => {
          try {
            await post('/api/consent', { track: 'moment', consentType: 'smart_nudge_purchase', exclusionsAcknowledged: true, dataSharingAgreed: true, language: app.lang });
            app.openPaymentModal({
              productId: n.productId,
              productTitle: n.productName,
              amountInr: n.premiumInr,
              metadata: { fromNudge: n.transactionId },
              onSuccess: () => { toast('Cover added to your wallet.', 'ok'); app.renderRoute(); }
            });
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch {
      box.innerHTML = '';
    }
  }

  async function render(root, app) {
    const { t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    root.innerHTML = '<div class="card">Loading Paytm Kavach Home…</div>';
    try {
      const data = await get('/api/dashboard');
      const s = data.summary;
      const upiHandle = `${data.user.fullName.split(' ')[0].toLowerCase()}@okpaytm`;

      const pitch = app.pitchMode;
      const isMerchant = data.user.role === 'merchant';
      const isIndividual = data.user.role === 'customer' && data.user.coverageType === 'individual';
      const isFamily = data.user.role === 'customer' && !isIndividual;
      const isAdmin = data.user.role === 'admin';
      const shopPolicy = (data.activePolicies || []).find((p) => p.track === 'shop');
      const gapCard = isMerchant && data.shop ? (shopPolicy ? `
        <div class="card gap-card covered reveal" style="margin-bottom:18px">
          <div class="gap-ic">🛡️</div>
          <div style="flex:1">
            <h3 style="margin:0">${esc(data.shop.shopName)} stock is covered</h3>
            <p class="mute" style="margin:4px 0 0">${esc(shopPolicy.policyNumber)} · ${inr(shopPolicy.coverageAmountInr)} sum insured${shopPolicy.metadata?.stockProofDate ? ` · stock proof dated ${esc(String(shopPolicy.metadata.stockProofDate).slice(0, 10))}` : ''}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="claims">Start a claim</button>
        </div>` : `
        <div class="card gap-card reveal" style="margin-bottom:18px">
          <div class="gap-ic pulse">⚠️</div>
          <div style="flex:1">
            <h3 style="margin:0">Your shop stock is not insured</h3>
            <p style="margin:4px 0 0">Today: <b class="count-up" data-count="${Number(data.shop.todaysCollectionInr) || 0}">${inr(data.shop.todaysCollectionInr)}</b> from ${Number(data.shop.todaysPaymentsCount) || 0} Paytm payments · ${inr(data.shop.monthlyVolumeInr)} a month. One fire or break-in could wipe out the stock behind it.</p>
          </div>
          <button type="button" class="btn btn-acc" data-nav="shop">📷 Scan my shop · 30 sec</button>
        </div>`) : '';

      const si = data.shopInsight;
      const merchantCard = isMerchant && si ? `
        <div class="card merchant-summary" style="margin-bottom:18px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
            <div>
              <div class="kpi-label">Merchant</div>
              <h2 style="margin:2px 0 0;font-size:20px">${esc(si.merchantName)}</h2>
              <div class="mute">${esc(si.shopName)}</div>
            </div>
            <span class="badge ${si.insured ? 'ok' : 'danger'}">${si.insured ? `Insured · ${esc(si.policyNumber)}` : 'Stock not insured'}</span>
          </div>
          <div class="summary-tiles">
            <div><span>Paytm sales, last 30 days</span><b>${inr(si.sales?.last30Inr || si.monthlyVolumeInr)}</b>${si.sales ? `<em class="${si.sales.trendPct >= 0 ? 'trend-up' : 'trend-down'}">${si.sales.trendPct >= 0 ? '▲' : '▼'} ${Math.abs(si.sales.trendPct)}% vs month before</em>` : ''}</div>
            <div><span>Insurance status</span><b>${si.insured ? `${inr(si.coverageAmountInr)} cover` : 'Not insured'}</b></div>
            <div><span>Estimated stock value</span><b>${si.estimatedStockValueInr != null ? inr(si.estimatedStockValueInr) : 'Not scanned yet'}</b>${si.estimatedStockValueInr != null ? `<em>${si.stockVerified ? 'Verified by you' : 'Not verified yet'}${si.salesStatus ? ` · ${esc(si.salesStatus)}` : ''}</em>` : ''}</div>
            <div><span>Recommended coverage</span><b>${si.recommendedCoverInr != null ? inr(si.recommendedCoverInr) : '—'}</b>${si.recommendedCoverInr == null ? '<em>Scan your shop to see it</em>' : ''}</div>
          </div>
          ${si.rescan ? `<div class="rescan ${si.rescan.due ? 'due' : (si.rescan.reasons.length ? 'soon' : '')}">
            <div><strong>${si.rescan.due ? 'Time to re-scan your stock' : `Next stock re-scan: ${esc(si.rescan.nextRescanDate)}`}</strong>
            <div style="font-size:12.5px">${si.rescan.reasons.length ? si.rescan.reasons.map((r) => esc(r)).join(' ') : `Re-scan every 30 days so your cover keeps up with your stock (last scan ${si.rescan.ageDays} day${si.rescan.ageDays === 1 ? '' : 's'} ago).`}</div></div>
            <button type="button" class="btn ${si.rescan.due ? 'btn-acc' : 'btn-secondary'} btn-sm" data-nav="shop">Re-scan now</button>
          </div>` : ''}
          ${si.sales ? `<div class="dash-sales">${window.RakshaCharts.salesChart(si.sales, { height: 110 })}</div>` : ''}
          ${si.latestClaim ? `<div class="claim-strip"><span>Latest claim <b>${esc(si.latestClaim.claimNumber)}</b></span><span class="badge cyan">${esc(si.latestClaim.status.replace(/_/g, ' '))}${si.latestClaim.draftConfirmed ? ' · draft confirmed' : ''}</span>${si.latestClaim.draftLossInr != null ? `<span>Draft loss ${inr(si.latestClaim.draftLossInr)}</span>` : ''}<span class="mute">Insurer decides</span><button type="button" class="btn btn-secondary btn-sm" data-nav="claims">View claim</button></div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn btn-acc btn-sm" data-nav="shop">${si.estimatedStockValueInr != null ? 'Review stock & cover' : 'Scan my shop'}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="wallet">Insurance Wallet</button>
          </div>
        </div>` : '';

      root.innerHTML = `
        ${merchantCard}
        <div id="dashNudges"></div>
        ${gapCard}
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
            ${isMerchant ? `<button type="button" class="quick-pay-btn" data-nav="shop">
              <span class="quick-pay-ic">📷</span>
              <span>${esc(t(lang, 'scanShopBtn'))}</span>
            </button>` : ''}
            ${isIndividual ? `<button type="button" ${pitch ? 'hidden' : ''} class="quick-pay-btn" data-nav="moment">
              <span class="quick-pay-ic">⚡</span>
              <span>Check Accident Cover</span>
            </button>` : ''}
            ${isFamily ? `<button type="button" ${pitch ? 'hidden' : ''} class="quick-pay-btn" data-nav="family">
              <span class="quick-pay-ic">🛡️</span>
              <span>Family Coverage</span>
            </button>` : ''}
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
            <span class="badge cyan">Paytm Kavach Suite</span>
          </div>
          ${pitch ? '<div class="roadmap-line">Next on the roadmap: same merchant, family cover next (Hindi/Kannada assistant already built).</div>' : ''}
          <div class="service-grid">
            ${isMerchant ? `<button type="button" class="service-tile" data-nav="shop">
              <span class="service-icon" style="background:linear-gradient(135deg,#06265a,#00baf2)">🏪</span>
              <strong>Shop Stock Cover</strong>
              <span class="mute" style="font-size:12px">AI video/photo stock scan</span>
            </button>` : ''}
            ${isFamily ? `<button type="button" ${pitch ? 'hidden' : ''} class="service-tile" data-nav="family">
              <span class="service-icon" style="background:linear-gradient(135deg,#065f46,#10b981)">👨‍👩‍👧</span>
              <strong>Family Shield</strong>
              <span class="mute" style="font-size:12px">EN/HI/KN AI & PDF check</span>
            </button>` : ''}
            ${isIndividual ? `<button type="button" ${pitch ? 'hidden' : ''} class="service-tile" data-nav="moment">
              <span class="service-icon" style="background:linear-gradient(135deg,#0369a1,#38bdf8)">🚌</span>
              <strong>Accident & Trip Cover</strong>
              <span class="mute" style="font-size:12px">Personal accident and ₹9 trip cover</span>
            </button>` : ''}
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
            ${isAdmin ? `<button type="button" class="service-tile" data-nav="admin">
              <span class="service-icon" style="background:linear-gradient(135deg,#7c2d12,#ea580c)">🔐</span>
              <strong>${esc(t(lang, 'nav.admin'))}</strong>
              <span class="mute" style="font-size:12px">POSP & compliance audit</span>
            </button>` : ''}
          </div>
        </div>

        <div class="grid grid-asymmetric" style="margin-bottom:18px">
          <!-- Passbook / Payment History Feed -->
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <h3 style="margin:0">Passbook & Recent Payments</h3>
              ${pitch || !isIndividual ? '' : '<button type="button" class="btn btn-secondary btn-sm" data-nav="moment">Check Accident / Trip Cover</button>'}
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
      window.RakshaFx?.countUp(root);
      if (isIndividual) loadNudges(app);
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
