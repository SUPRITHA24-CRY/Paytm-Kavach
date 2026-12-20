window.RakshaMoment = (() => {
  const { get, post, put, esc, inr, toast } = window.RakshaApi;

  const state = {
    transactions: [],
    recommendations: [],
    preferences: null,
    selectedRecId: null,
    optInChecked: false,
    issuedPolicy: null
  };

  async function render(root, app) {
    root.innerHTML = '<div class="card">Loading Context-Aware Insurance Engine…</div>';
    try {
      const data = await get('/api/moment/overview');
      state.transactions = data.transactions;
      state.recommendations = data.recommendations;
      state.preferences = data.preferences;
      if (!state.selectedRecId && state.recommendations.length) {
        state.selectedRecId = state.recommendations[0].id;
      }
    } catch (err) {
      root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
      return;
    }

    const { t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    const activeRec = state.recommendations.find((r) => r.id === state.selectedRecId) || state.recommendations[0];
    const activeTx = activeRec ? state.transactions.find((t) => t.id === activeRec.transactionId) : null;
    const prefs = state.preferences;
    const claimDecisionBox = await window.RakshaClaims.renderDomainDecisionBox('moment', 'Accident & Trip Coverage');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h1>${esc(t(lang, 'momentTitle'))}</h1>
          <p>${esc(t(lang, 'momentSub'))}</p>
        </div>
        <span class="badge cyan">Never Auto-Added</span>
      </div>

      ${claimDecisionBox}

      <div class="grid grid-asymmetric" style="margin-bottom:18px">
        <div class="card">
          <h3>Test / Simulate a Payment Moment</h3>
          <form id="momentEvalForm" class="grid grid-3" style="align-items:end">
            <div class="field" style="margin-bottom:0">
              <label for="moTitle">Merchant or Payment Description</label>
              <input class="input" id="moTitle" placeholder="e.g. Overnight bus Mysuru-Bengaluru" value="Intercity Bus Ticket, Pune to Mumbai" required>
            </div>
            <div class="field" style="margin-bottom:0">
              <label for="moCategory">Category Hint</label>
              <select class="input" id="moCategory">
                <option value="">Auto-detect from title</option>
                <option value="intercity_travel">Intercity Travel</option>
                <option value="medical_emergency">Medical / Hospital</option>
                <option value="electronics">High-Value Electronics</option>
                <option value="daily_groceries">Daily Groceries</option>
                <option value="fuel_commute">Routine Fuel</option>
              </select>
            </div>
            <div style="display:flex;gap:8px">
              <div class="field" style="margin-bottom:0;flex:1">
                <label for="moAmount">Amount (₹)</label>
                <input class="input" id="moAmount" type="number" min="1" value="650" required>
              </div>
              <button type="submit" class="btn btn-primary">Evaluate</button>
            </div>
          </form>

          <h3 style="margin:18px 0 8px">Evaluated Transactions (Click to inspect AI decision)</h3>
          <div style="display:grid;gap:8px">
            ${state.recommendations.map((rec) => {
              const tx = state.transactions.find((t) => t.id === rec.transactionId) || {};
              const badgeCls = rec.decision === 'offered' ? 'ok' : rec.decision === 'suppressed' ? 'danger' : 'warn';
              return `
                <button type="button" class="card" style="text-align:left;padding:12px;border:2px solid ${rec.id === activeRec?.id ? 'var(--cyan)' : 'var(--line)'};display:flex;justify-content:space-between;align-items:center;gap:12px" data-pick-rec="${esc(rec.id)}">
                  <div>
                    <strong>${esc(tx.merchantOrTitle || 'Transaction')}</strong>
                    <div class="mute" style="font-size:12px">${esc(tx.category || '')} · ${inr(tx.amountInr || 0)}</div>
                  </div>
                  <div style="text-align:right">
                    <span class="badge ${badgeCls}">${esc(rec.decision.toUpperCase())}</span>
                    <div class="mute" style="font-size:11.5px;margin-top:3px">Risk ${rec.riskScore} · Rel ${rec.relevanceScore}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="grid" style="align-content:start">
          <div class="card">
            <h3>AI Decision & Explainability</h3>
            ${activeRec ? `
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <strong>${esc(activeTx?.merchantOrTitle || '')}</strong>
                <span class="badge ${activeRec.decision === 'offered' ? 'ok' : activeRec.decision === 'suppressed' ? 'danger' : 'warn'}">
                  ${esc(activeRec.decision.toUpperCase())}
                </span>
              </div>

              <div class="grid grid-2" style="margin-bottom:10px">
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12px"><span>Risk Score</span><b>${activeRec.riskScore}/100</b></div>
                  <div class="progress-track"><div class="progress-fill" style="width:${activeRec.riskScore}%;background:#0a3c85"></div></div>
                </div>
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12px"><span>Relevance Score</span><b>${activeRec.relevanceScore}/100</b></div>
                  <div class="progress-track"><div class="progress-fill" style="width:${activeRec.relevanceScore}%;background:#00baf2"></div></div>
                </div>
              </div>

              <div class="alert ${activeRec.decision === 'offered' ? 'ok' : activeRec.decision === 'suppressed' ? 'danger' : 'info'}">
                <strong>Why:</strong> ${esc(activeRec.explanation)}
                ${activeRec.safeguardTriggered ? `<div style="margin-top:5px"><strong>Safeguard:</strong> <code>${esc(activeRec.safeguardTriggered)}</code></div>` : ''}
              </div>

              ${activeRec.decision === 'offered' ? `
                <div class="card" style="background:var(--surface-soft);padding:14px;margin-top:12px;border:2px solid ${state.optInChecked ? 'var(--ok)' : 'var(--cyan)'}">
                  <h4 style="margin:0 0 4px">Optional Trip Accident Cover · ₹9</h4>
                  <p class="mute" style="margin:0 0 8px">₹2,00,000 cover for this trip only. Unchecked by default.</p>
                  <label class="check-row">
                    <input type="checkbox" id="moOptIn" ${state.optInChecked ? 'checked' : ''}>
                    <span>Yes, manually add ₹9 accident cover to this checkout</span>
                  </label>
                  <div style="display:flex;gap:8px;margin-top:8px">
                    <button type="button" class="btn btn-acc btn-sm" style="flex:1" id="moPayBtn" ${state.optInChecked ? '' : 'disabled'}>
                      Pay Cover (₹9)
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm" id="moDismissBtn">No Thanks</button>
                  </div>
                </div>
              ` : ''}

              ${state.issuedPolicy ? `
                <div class="alert ok">
                  <strong>Trip Policy Issued ✓</strong> ${esc(state.issuedPolicy.policyNumber)}
                </div>
              ` : ''}
            ` : '<p class="mute">Select or evaluate a transaction to inspect the AI decision.</p>'}
          </div>

          <div class="card">
            <h3>Customer Preferences & Consent</h3>
            <div class="row-kv"><span>Offers shown this week</span><b>${prefs.offersShownThisWeek} / ${prefs.maxOffersPerWeek}</b></div>
            <div class="row-kv"><span>Ignored streak (backoff at 3)</span><b>${prefs.ignoredStreak} / 3</b></div>

            <label class="check-row" style="margin-top:6px">
              <input type="checkbox" id="prefEnabled" ${prefs.enabled ? 'checked' : ''}>
              <span>Allow context-aware insurance offers (opt-in)</span>
            </label>
            <label class="check-row">
              <input type="checkbox" id="prefDistress" ${prefs.suppressMedicalDistress ? 'checked' : ''}>
              <span>Suppress offers during medical / hospital payments</span>
            </label>
            <div class="field" style="margin-top:6px">
              <label for="prefMaxWeek">Weekly Frequency Cap</label>
              <input class="input" id="prefMaxWeek" type="number" min="0" max="10" value="${prefs.maxOffersPerWeek}">
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-navy btn-sm" id="savePrefsBtn" style="flex:1">Save Preferences</button>
              <button type="button" class="btn btn-secondary btn-sm" id="resetCooldownBtn">Reset Cooldown</button>
            </div>
          </div>
        </div>
      </div>
    `;

    bindEvents(root, app, activeRec, activeTx);
  }

  function bindEvents(root, app, activeRec, activeTx) {
    document.getElementById('momentEvalForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await post('/api/moment/evaluate', {
          merchantOrTitle: document.getElementById('moTitle').value,
          category: document.getElementById('moCategory').value,
          amountInr: Number(document.getElementById('moAmount').value)
        });
        state.selectedRecId = res.recommendation.id;
        state.optInChecked = false;
        toast(`Evaluated: ${res.recommendation.decision.toUpperCase()}`, res.recommendation.decision === 'offered' ? 'ok' : 'info');
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-pick-rec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedRecId = btn.dataset.pickRec;
        state.optInChecked = false;
        render(root, app);
      });
    });

    document.getElementById('moOptIn')?.addEventListener('change', (e) => {
      state.optInChecked = e.target.checked;
      render(root, app);
    });

    document.getElementById('moDismissBtn')?.addEventListener('click', async () => {
      if (!activeRec) return;
      await post(`/api/moment/recommendation/${activeRec.id}/action`, { action: 'dismissed' });
      toast('Offer dismissed. Cooldown counter updated.', 'info');
      render(root, app);
    });

    document.getElementById('moPayBtn')?.addEventListener('click', () => {
      if (!activeRec || !state.optInChecked) return;
      app.openPaymentModal({
        productId: 'prod_moment_transit',
        productTitle: 'One-Tap Overnight Transit Accident Cover',
        amountInr: 9,
        metadata: { route: activeTx?.merchantOrTitle || 'Intercity Trip' },
        onSuccess: async (policy) => {
          await post(`/api/moment/recommendation/${activeRec.id}/action`, { action: 'accepted' });
          state.issuedPolicy = policy;
          render(root, app);
        }
      });
    });

    document.getElementById('savePrefsBtn')?.addEventListener('click', async () => {
      try {
        await put('/api/moment/preferences', {
          enabled: document.getElementById('prefEnabled').checked,
          suppressMedicalDistress: document.getElementById('prefDistress').checked,
          maxOffersPerWeek: Number(document.getElementById('prefMaxWeek').value)
        });
        toast('Consent & offer preferences saved.', 'ok');
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('resetCooldownBtn')?.addEventListener('click', async () => {
      await put('/api/moment/preferences', { resetCooldown: true });
      toast('Frequency & cooldown counters reset for demo.', 'ok');
      render(root, app);
    });
  }

  return { render };
})();
