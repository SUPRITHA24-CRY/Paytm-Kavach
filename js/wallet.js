window.RakshaWallet = (() => {
  const { get, esc, inr, toast, getToken } = window.RakshaApi;

  async function render(root, app) {
    root.innerHTML = '<div class="card">Loading Insurance Wallet…</div>';
    try {
      const [walletData, payData] = await Promise.all([
        get('/api/wallet/policies'),
        get('/api/payments/history')
      ]);

      const { t } = window.RakshaI18n;
      const lang = app.lang || 'en';
      const policies = walletData.policies || [];
      const reminders = walletData.reminders || [];
      const payments = payData.payments || [];
      const active = policies.filter((p) => p.status === 'active');
      const history = policies.filter((p) => p.status !== 'active');

      root.innerHTML = `
        <div class="section-head">
          <div>
            <h1>${esc(t(lang, 'walletTitle'))}</h1>
            <p>${esc(t(lang, 'walletSub'))}</p>
          </div>
          <button type="button" class="btn btn-primary" data-wallet-nav="claims">Start a Claim</button>
        </div>

        ${reminders.length ? `
          <div class="alert warn" style="margin-top:0;margin-bottom:16px">
            <strong>Renewal Reminders (${reminders.length}):</strong>
            ${reminders.map((r) => `Policy <b>${esc(r.policyNumber)}</b> (${esc(r.title)}) renews on <b>${esc(r.renewalDate)}</b> (${r.daysRemaining} days left).`).join(' · ')}
          </div>
        ` : ''}

        <div class="card" style="margin-bottom:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h3 style="margin:0">Active Policies (${active.length})</h3>
            <span class="badge ok">Partner Verified</span>
          </div>
          ${active.length ? `
            <div class="grid grid-2">
              ${active.map((pol) => `
                <div class="card" style="background:var(--surface-soft);padding:16px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <span class="badge cyan">${esc(pol.track.toUpperCase())}</span>
                    <span class="badge ${pol.renewalSoon ? 'warn' : 'ok'}">${pol.renewalSoon ? `Renews in ${pol.daysToRenewal}d` : 'Active'}</span>
                  </div>
                  <h4 style="margin:10px 0 4px">${esc(pol.title)}</h4>
                  <div class="mute" style="font-size:12.5px;margin-bottom:10px">${esc(pol.policyNumber)} · ${esc(pol.insurerName)}</div>

                  <div class="row-kv"><span>Coverage Amount</span><b>${inr(pol.coverageAmountInr)}</b></div>
                  <div class="row-kv"><span>Premium</span><b>${inr(pol.premiumAmountInr)}/yr</b></div>
                  ${pol.metadata?.paymentPlan === 'soundbox_daily' ? (() => {
                    const daysPaid = Math.min(365, Math.max(1, Math.floor((Date.now() - new Date(pol.issuedAt).getTime()) / 86400000) + 1));
                    const daily = Number(pol.metadata.dailyDeductionInr) || 0;
                    return `<div class="soundbox-plan"><strong>Daily Soundbox deduction</strong>
                      <div class="row-kv"><span>Per day</span><b>₹${daily.toFixed(2)}</b></div>
                      <div class="row-kv"><span>Days covered so far</span><b>${daysPaid} of 365</b></div>
                      <div class="row-kv"><span>Deducted so far</span><b>₹${(daysPaid * daily).toFixed(2)}</b></div>
                      <div class="mute" style="font-size:11.5px">Next deduction: tomorrow from your Soundbox collections (demo schedule, no real money).</div></div>`;
                  })() : ''}
                  <div class="row-kv"><span>Status</span><b>${esc(String(pol.status || '').toUpperCase())}</b></div>
                  <div class="row-kv"><span>Purchased</span><b>${pol.issuedAt ? esc(new Date(pol.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })) : '—'}</b></div>
                  <div class="row-kv"><span>Renewal Date</span><b>${esc(pol.renewalDate)}</b></div>
                  ${pol.metadata?.inventoryRecordId ? `
                    <div class="verify-record">
                      <strong>Inventory verification record</strong>
                      <div class="row-kv"><span>Verified stock value</span><b>${inr(pol.metadata.verifiedValuationInr)}</b></div>
                      <div class="row-kv"><span>Stock lines / units</span><b>${Number(pol.metadata.stockLines) || 0} / ${Number(pol.metadata.itemsCounted) || 0}</b></div>
                      <div class="row-kv"><span>Stock proof date</span><b>${pol.metadata.stockProofDate ? esc(new Date(pol.metadata.stockProofDate).toLocaleString('en-IN')) : '—'}</b></div>
                      <div class="row-kv"><span>Scan method</span><b>${esc({ live_ai: 'Live AI scan', manual_entry: 'Manual entry', simulation: 'Sample data' }[pol.metadata.scanMode] || pol.metadata.scanMode || '—')}</b></div>
                      <div class="row-kv"><span>Fingerprint</span><code>${esc(pol.metadata.videoFingerprint || '—')}</code></div>
                      <div class="row-kv"><span>Payment</span><b>${esc(pol.metadata.gateway === 'razorpay_test' ? 'Razorpay Test Mode' : 'Demo simulation')} · no real money</b></div>
                    </div>` : ''}
                  <div class="row-kv"><span>Partner Ref</span><code>${esc(pol.partnerVerificationRef || 'Verified')}</code></div>

                  <div class="alert info" style="font-size:12.5px">
                    <strong>Key Exclusions:</strong> ${(pol.exclusions || []).slice(0, 2).map((e) => esc(e)).join(' ')}
                  </div>

                  <div style="display:flex;gap:8px;margin-top:12px">
                    <button type="button" class="btn btn-navy btn-sm" style="flex:1" data-download-pol="${esc(pol.id)}" data-pol-num="${esc(pol.policyNumber)}">
                      Download Policy Info
                    </button>
                    <button type="button" class="btn btn-acc btn-sm" data-file-claim="${esc(pol.id)}">File a Claim</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="mute">No active policies for this account yet.</p>'}
        </div>

        <div class="grid grid-2">
          <div class="card">
            <h3>Policy History (${history.length})</h3>
            ${history.length ? history.map((pol) => `
              <div class="row-kv">
                <div>
                  <strong>${esc(pol.title)}</strong>
                  <div class="mute" style="font-size:12px">${esc(pol.policyNumber)} · Ended ${esc(pol.renewalDate)}</div>
                </div>
                <span class="badge">${esc(pol.status.toUpperCase())}</span>
              </div>
            `).join('') : '<p class="mute">No expired or cancelled policies.</p>'}
          </div>

          <div class="card">
            <h3>Payment History (${payments.length})</h3>
            ${payments.length ? payments.map((pay) => `
              <div class="row-kv">
                <div>
                  <strong>${inr(pay.amountInr)} · ${esc(pay.productId)}</strong>
                  <div class="mute" style="font-size:12px">${esc(pay.gateway)} · Order ${esc(pay.gatewayOrderId)}</div>
                </div>
                <span class="badge ${pay.status === 'failed' ? 'danger' : 'ok'}">${esc(pay.status)}</span>
              </div>
            `).join('') : '<p class="mute">No payment transactions recorded yet.</p>'}
          </div>
        </div>
      `;

      root.querySelectorAll('[data-wallet-nav]').forEach((btn) => {
        btn.addEventListener('click', () => app.navigate(btn.dataset.walletNav));
      });

      root.querySelectorAll('[data-file-claim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sessionStorage.setItem('raksha_claim_policy', btn.dataset.fileClaim);
          app.navigate('claims');
        });
      });

      root.querySelectorAll('[data-download-pol]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const id = btn.dataset.downloadPol;
            const num = btn.dataset.polNum;
            const headers = {};
            const tok = getToken();
            if (tok) headers.Authorization = `Bearer ${tok}`;
            const resp = await fetch(`/api/wallet/policies/${encodeURIComponent(id)}/document`, { headers, credentials: 'include' });
            if (!resp.ok) throw new Error('Download failed');
            const text = await resp.text();
            const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${num}-summary.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast(`Downloaded ${num} summary.`, 'ok');
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
    }
  }

  return { render };
})();
