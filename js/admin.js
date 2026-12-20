window.RakshaAdmin = (() => {
  const { get, post, patch, esc, inr, toast } = window.RakshaApi;

  async function render(root, app) {
    root.innerHTML = '<div class="card">Checking Compliance Admin permissions…</div>';
    try {
      const data = await get('/api/admin/overview');
      const { t } = window.RakshaI18n;
      const lang = app.lang || 'en';
      const m = data.metrics;
      const r = data.recStats;
      const usersById = new Map(data.users.map((user) => [user.id, user]));

      root.innerHTML = `
        <div class="section-head">
          <div>
            <h1>${esc(t(lang, 'adminTitle'))}</h1>
            <p>${esc(t(lang, 'adminSub'))}</p>
          </div>
          <span class="badge ok">RBAC: ADMIN VERIFIED</span>
        </div>

        <div class="grid grid-4" style="margin-bottom:18px">
          <div class="card"><div class="kpi-label">Registered Users</div><div class="kpi-value">${m.usersCount}</div><div class="mute">${m.consentsCount} DPDP consents</div></div>
          <div class="card"><div class="kpi-label">POSP Merchants</div><div class="kpi-value">${m.verifiedShopsCount} / ${m.merchantsCount}</div><div class="mute">Verified counter sellers</div></div>
          <div class="card"><div class="kpi-label">Total Premiums</div><div class="kpi-value">${inr(m.totalPremiumInr)}</div><div class="mute">${m.policiesCount} policies issued</div></div>
          <div class="card"><div class="kpi-label">Claims & Alerts</div><div class="kpi-value">${m.claimsCount} / ${m.alertsCount}</div><div class="mute">Open claims / alerts</div></div>
        </div>

        <div class="grid grid-2" style="margin-bottom:18px">
          <div class="card">
            <h3>AI Recommendation Engine Stats</h3>
            <div style="display:grid;gap:10px;margin-top:10px">
              ${statBar('Offered (High Relevance)', r.offered, Math.max(1, r.total), '#0a8f5a')}
              ${statBar('Silent (Low Risk / Capped)', r.silent, Math.max(1, r.total), '#00baf2')}
              ${statBar('Suppressed (Medical Safeguard)', r.suppressed, Math.max(1, r.total), '#c2410c')}
              ${statBar('Accepted by Users', r.accepted, Math.max(1, r.total), '#06265a')}
            </div>
          </div>

          <div class="card">
            <h3>Suspicious Activity & Compliance Alerts (${data.alerts.length})</h3>
            ${data.alerts.length ? data.alerts.slice(0, 6).map((a) => `
              <div class="alert ${a.severity === 'alert' ? 'danger' : 'warn'}" style="margin-top:8px">
                <strong>${esc(a.action)}</strong> · <span class="mute">${esc(a.createdAt.slice(0, 19).replace('T', ' '))}</span>
                <div style="font-size:12.5px">${esc(JSON.stringify(a.details))}</div>
              </div>
            `).join('') : '<p class="mute">No suspicious alerts.</p>'}
          </div>
        </div>

        <div class="card" style="margin-bottom:18px">
          <h3>Shopkeeper POSP Verification</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Shop Name</th><th>City</th><th>Monthly Volume</th><th>POSP Certificate</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${data.shops.map((s) => `
                  <tr>
                    <td><strong>${esc(s.shopName)}</strong><br><span class="mute">${esc(s.category)}</span></td>
                    <td>${esc(s.city)}</td>
                    <td>${inr(s.monthlyVolumeInr)}</td>
                    <td><code>${esc(s.pospCertificateId)}</code><br><span class="mute">Valid till ${esc(s.pospValidUntil)}</span></td>
                    <td><span class="badge ${s.pospVerified ? 'ok' : 'warn'}">${s.pospVerified ? 'Verified' : 'Pending'}</span></td>
                    <td>
                      <button type="button" class="btn btn-sm ${s.pospVerified ? 'btn-danger' : 'btn-primary'}" data-verify-shop="${esc(s.id)}" data-next-state="${!s.pospVerified}">
                        ${s.pospVerified ? 'Revoke' : 'Verify POSP'}
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px">
          <h3>Admin Claim Review & Decision</h3>
          <div class="alert info"><strong>Admin action:</strong> Review each complete claim and choose whether to approve or reject it here. This demo portal records an admin decision; it is not a real insurer decision or payment confirmation.</div>
          ${data.claims.length ? data.claims.map((claim) => {
            const customer = usersById.get(claim.userId);
            const canDecide = claim.status === 'under_insurer_review' && !(claim.missingDocuments || []).length;
            const statusClass = claim.status === 'rejected' ? 'danger'
              : ['approved', 'settled'].includes(claim.status) ? 'ok' : 'warn';
            return `
              <div class="card" data-admin-claim="${esc(claim.id)}" style="margin-top:10px">
                <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
                  <div>
                    <strong>${esc(claim.claimNumber)}</strong> · ${esc(customer?.fullName || 'Customer')}
                    <div class="mute">${esc(claim.incidentSummary)} · Claimed ${inr(claim.claimedAmountInr)}</div>
                  </div>
                  <span class="badge ${statusClass}">${esc(claim.status.replace(/_/g, ' ').toUpperCase())}</span>
                </div>
                ${canDecide ? `
                  <div class="card" style="margin-top:10px;border:2px solid var(--cyan)">
                    <div class="alert warn"><strong>Admin decision required:</strong> Should this claim be approved?</div>
                    <div class="field" style="margin:10px 0">
                      <label>Admin review note</label>
                      <textarea class="input" data-claim-decision-note rows="2" minlength="5" maxlength="500" required placeholder="Explain the reason for this decision"></textarea>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                      <button type="button" class="btn btn-primary btn-sm" data-claim-decision="approved">Approve Claim</button>
                      <button type="button" class="btn btn-danger btn-sm" data-claim-decision="rejected">Reject Claim</button>
                    </div>
                  </div>
                ` : claim.decisionNote ? `
                  <div class="mute" style="margin-top:8px">Admin decision note: ${esc(claim.decisionNote)}</div>
                  <div class="mute" style="font-size:12px">Recorded ${esc(claim.decisionAt?.slice(0, 19).replace('T', ' ') || '')}</div>
                ` : `<div class="mute" style="margin-top:8px">${(claim.missingDocuments || []).length ? 'Waiting for required documents.' : 'No decision action for this status.'}</div>`}
              </div>
            `;
          }).join('') : '<p class="mute">No claims have been filed.</p>'}
        </div>

        <div class="grid grid-2">
          <div class="card">
            <h3>User Management</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Control</th></tr></thead>
                <tbody>
                  ${data.users.map((u) => `
                    <tr>
                      <td><strong>${esc(u.fullName)}</strong><br><span class="mute">${esc(u.email)}</span></td>
                      <td><span class="badge">${esc(u.role)}</span></td>
                      <td><span class="badge ${u.isActive ? 'ok' : 'danger'}">${u.isActive ? 'Active' : 'Disabled'}</span></td>
                      <td>
                        <button type="button" class="btn btn-sm btn-secondary" data-toggle-user="${esc(u.id)}" data-active="${!u.isActive}">
                          ${u.isActive ? 'Disable' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <h3>Login, Insurance & Claim Audit Log</h3>
            <div style="max-height:310px;overflow-y:auto">
              ${data.auditLogs.map((l) => {
                const actionLabel = l.action === 'USER_LOGGED_IN' ? 'Successful login'
                  : l.action === 'CUSTOMER_INSURANCE_APPROVED' ? 'Customer approved insurance purchase'
                    : l.action.replace(/_/g, ' ');
                const detail = l.action === 'CUSTOMER_INSURANCE_APPROVED'
                  ? `${l.details.productTitle || 'Insurance policy'} · Policy ${l.details.policyNumber || ''} · Premium ${inr(l.details.premiumAmountInr)} · Cover ${inr(l.details.coverageAmountInr)}`
                  : l.action === 'USER_LOGGED_IN'
                    ? `${l.actorEmail || ''} · ${l.details.role || ''}`
                    : JSON.stringify(l.details);
                return `
                <div class="row-kv" style="font-size:12.5px">
                  <div>
                    <strong>${esc(actionLabel)}</strong>
                    <div class="mute">${esc(l.actorName || 'System')} · ${esc(l.createdAt.slice(0, 19).replace('T', ' '))}</div>
                    <div class="mute">${esc(detail)}</div>
                  </div>
                  <span class="badge ${l.severity === 'alert' ? 'danger' : l.severity === 'warning' ? 'warn' : ''}">${esc(l.severity)}</span>
                </div>
              `;}).join('')}
            </div>
          </div>
        </div>
      `;

      root.querySelectorAll('[data-verify-shop]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await post(`/api/admin/shops/${encodeURIComponent(btn.dataset.verifyShop)}/verify`, {
              pospVerified: btn.dataset.nextState === 'true'
            });
            toast('POSP verification status updated.', 'ok');
            render(root, app);
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      root.querySelectorAll('[data-toggle-user]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await patch(`/api/admin/users/${encodeURIComponent(btn.dataset.toggleUser)}`, {
              isActive: btn.dataset.active === 'true'
            });
            toast('User status updated.', 'ok');
            render(root, app);
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      root.querySelectorAll('[data-claim-decision]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const claimCard = btn.closest('[data-admin-claim]');
          const note = claimCard.querySelector('[data-claim-decision-note]').value.trim();
          if (note.length < 5) {
            toast('Enter an insurer decision note of at least 5 characters.', 'error');
            return;
          }

          claimCard.querySelectorAll('[data-claim-decision]').forEach((action) => { action.disabled = true; });
          try {
            await patch(`/api/admin/claims/${encodeURIComponent(claimCard.dataset.adminClaim)}/decision`, {
              decision: btn.dataset.claimDecision,
              note
            });
            toast(`Admin decision recorded: ${btn.dataset.claimDecision}.`, 'ok');
            render(root, app);
          } catch (err) {
            toast(err.message, 'error');
            claimCard.querySelectorAll('[data-claim-decision]').forEach((action) => { action.disabled = false; });
          }
        });
      });
    } catch (err) {
      root.innerHTML = `
        <div class="card" style="max-width:620px;margin:20px auto">
          <h2>Admin Access Required (RBAC Enforced)</h2>
          <p class="mute">${esc(err.message)}</p>
          <div class="alert warn">
            The backend enforces strict role-based access control on <code>/api/admin/*</code>. Sign in as an Admin or switch to the Compliance Admin demo persona to inspect this dashboard.
          </div>
          <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
            <button type="button" class="btn btn-navy" id="adminDemoSwitchBtn">Switch to Compliance Admin Demo</button>
            <button type="button" class="btn btn-secondary" id="adminOpenAuthBtn">Open Sign In Modal</button>
          </div>
        </div>
      `;
      document.getElementById('adminDemoSwitchBtn')?.addEventListener('click', () => app.switchDemoPersona('admin'));
      document.getElementById('adminOpenAuthBtn')?.addEventListener('click', () => app.openAuthModal());
    }
  }

  function statBar(label, val, max, color) {
    return `
      <div>
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px">
          <span>${esc(label)}</span>
          <strong>${val}</strong>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, (val / max) * 100)}%;background:${color}"></div></div>
      </div>
    `;
  }

  return { render };
})();
