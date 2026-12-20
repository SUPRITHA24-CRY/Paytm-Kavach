window.RakshaClaims = (() => {
  const { get, post, put, request, esc, inr, toast } = window.RakshaApi;

  async function render(root, app) {
    root.innerHTML = '<div class="card">Loading AI Claim Management…</div>';
    try {
      const data = await get('/api/claims');
      const { t } = window.RakshaI18n;
      const lang = app.lang || 'en';
      const claims = data.claims || [];
      const policies = data.policies || [];
      const policyById = new Map(policies.map((p) => [p.id, p]));
      const claimHelp = app.user?.role === 'merchant'
        ? '<strong>AI damage re-scan (shop):</strong> Upload photos after a fire, flood or break-in. The AI compares them with the dated stock list behind your policy.'
        : app.user?.coverageType === 'individual'
          ? '<strong>Accident document check:</strong> Upload discharge summaries, FIRs, medical bills and travel documents relevant to the incident.'
          : '<strong>Family document check:</strong> Upload discharge summaries, hospital bills and identity documents for the insured family member.';
      const incidentPlaceholder = app.user?.role === 'merchant'
        ? 'e.g. Short-circuit fire damaged shelves and stock.'
        : app.user?.coverageType === 'individual'
          ? 'e.g. Road accident while travelling or overnight trip injury.'
          : 'e.g. Hospital admission for an insured family member.';
      const preselect = sessionStorage.getItem('raksha_claim_policy') || '';
      sessionStorage.removeItem('raksha_claim_policy');
      if (preselect) root.dataset.focusClaimForm = '1';

      root.innerHTML = `
        <div class="section-head">
          <div>
            <h1>${esc(t(lang, 'claimsTitle'))}</h1>
            <p>${esc(t(lang, 'claimsSub'))}</p>
          </div>
          <span class="badge warn">AI Assists Prep Only · Insurer Decides</span>
        </div>

        <div class="grid grid-asymmetric" style="margin-bottom:18px">
          <div class="card">
            <h3>Start a New Claim</h3>
            <form id="startClaimForm">
              <div class="field">
                <label for="clmPolicy">Select Insurance Policy</label>
                <select class="input" id="clmPolicy" required>
                  ${policies.length
                    ? policies.map((p) => `<option value="${esc(p.id)}" ${p.id === preselect ? 'selected' : ''}>${esc(p.policyNumber)} — ${esc(p.title)} (${inr(p.coverageAmountInr)})</option>`).join('')
                    : '<option value="">No policies available</option>'}
                </select>
              </div>
              <div class="grid grid-2">
                <div class="field">
                  <label for="clmDate">Incident Date</label>
                  <input class="input" id="clmDate" type="date" value="${new Date().toISOString().slice(0, 10)}" required>
                </div>
                <div class="field">
                  <label for="clmAmt">Claimed Amount (₹)</label>
                  <input class="input" id="clmAmt" type="number" min="100" value="3000" required>
                </div>
              </div>
              <div class="field">
                <label for="clmDesc">Incident Summary</label>
                <textarea class="input" id="clmDesc" rows="3" placeholder="${esc(incidentPlaceholder)}" required></textarea>
              </div>
              <button type="submit" class="btn btn-primary" ${policies.length ? '' : 'disabled'}>Initiate Claim & Check Requirements</button>
            </form>
          </div>

          <div class="card">
            <h3>How Kavach AI Helps with Claims</h3>
            <div class="alert info" style="margin-top:0">
              ${claimHelp}
            </div>
            <div class="alert warn">
              <strong>Missing Paperwork Detection:</strong> Flags missing items from the insurer checklist before submission to avoid rejection delays.
            </div>
            <div class="alert ok">
              <strong>Regulatory Boundary:</strong> AI prepares and explains requirements; it <em>never</em> independently approves or rejects insurance claims.
            </div>
          </div>
        </div>

        <div class="grid">
          ${claims.length ? claims.map((c) => renderClaimCard(c, policyById.get(c.policyId))).join('') : '<div class="card"><p class="mute">No claims filed yet. Use the form above to start one.</p></div>'}
        </div>
      `;

      bindEvents(root, app);
    } catch (err) {
      root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
    }
  }

  const LEVEL_LABEL = { destroyed: 'Destroyed', heavy: 'Heavy', partial: 'Partial', minor: 'Minor' };
  const FLAG_LABEL = {
    not_in_baseline: 'Not in stock proof: needs an invoice',
    more_than_baseline: 'AI saw more than the stock proof: capped',
    low_confidence: 'Low confidence: human review',
    unclear_observation: 'Unclear in photo: human review',
    reported_missing: 'Reported missing: human review'
  };

  function renderDamageDraft(d, c) {
    if (!d) return '';
    const modeBadge = d.mode === 'live_ai'
      ? `<span class="badge ok">Live AI · ${esc(d.model || '')}</span>`
      : d.mode === 'manual_entry'
        ? '<span class="badge danger">AI scan failed · no sample data used</span>'
        : '<span class="badge warn">Simulation Mode · sample, not an AI assessment</span>';
    if (d.mode === 'manual_entry') {
      return `<div class="damage-draft">${modeBadge}<div class="alert warn" style="margin-top:8px">${esc(d.notes)}</div></div>`;
    }
    const saved = c.merchantDraft || null;
    const view = saved || d;
    const savedById = new Map((saved?.lines || []).map((l) => [l.id, l]));
    // Show every AI line; lines the merchant removed stay listed, unticked.
    const rows = (d.lines || []).map((l) => ({ ai: l, cur: saved ? savedById.get(l.id) || null : l }));
    const pct = d.baselineValueInr ? Math.min(100, Math.round((view.draftLossInr / d.baselineValueInr) * 100)) : 0;
    const lvlOpts = (sel) => Object.entries(LEVEL_LABEL).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
    return `
      <div class="damage-draft" data-draft-claim="${esc(c.id)}">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
          <h4 style="margin:0">${saved ? 'Your reviewed claim draft' : 'AI draft: review and edit'}</h4>
          <div style="display:flex;gap:6px;flex-wrap:wrap">${modeBadge}<span class="badge cyan">${esc(String(d.incidentType || 'unclear').toUpperCase())}</span>${saved ? `<span class="badge ok">Saved ${esc(new Date(saved.savedAt).toLocaleString('en-IN'))}</span>` : '<span class="badge warn">Not saved yet</span>'}</div>
        </div>
        <div class="loss-kpis">
          <div><span class="kpi-label">Draft loss</span><b data-draft-total>${inr(view.draftLossInr)}</b></div>
          <div><span class="kpi-label">You claimed</span><b>${inr(d.claimedAmountInr)}</b></div>
          <div><span class="kpi-label">Stock proof</span><b>${inr(d.baselineValueInr)}</b><span class="mute" style="font-size:11px">${esc(String(d.baselineDate || '').slice(0, 10))}</span></div>
          <div><span class="kpi-label">Sum insured</span><b>${inr(d.sumInsuredInr)}</b></div>
        </div>
        <div class="loss-meter" title="Draft loss as a share of the stock proof"><span style="--w:${pct}%"></span></div>
        <div class="mute" style="font-size:12px;margin:4px 0 8px">${pct}% of the dated stock proof${view.cappedAtSumInsured ? ' · capped at the sum insured' : ''}. Loss = affected qty × unit price from the stock proof × damage share.</div>
        <div class="table-wrap">
          <table class="draft-table">
            <thead><tr><th>Keep</th><th>Item</th><th>Verified qty</th><th>Visible remaining</th><th>Affected qty</th><th>Damage</th><th>Loss</th><th>AI conf.</th><th>Review</th></tr></thead>
            <tbody>
              ${rows.map(({ ai, cur }) => {
                const l = cur || ai;
                const flags = ai.flags || [];
                return `
                <tr class="${flags.length ? 'row-flag' : ''} ${cur ? '' : 'row-removed'}" data-line="${esc(ai.id)}" data-price="${Number(ai.unitPriceInr) || 0}" data-counts="${ai.countsTowardDraft ? 1 : 0}">
                  <td><input type="checkbox" data-f="include" ${cur ? 'checked' : ''} aria-label="Keep this line"></td>
                  <td><strong>${esc(ai.name)}</strong>${ai.evidence ? `<div class="mute" style="font-size:11.5px">${esc(ai.evidence)}</div>` : ''}${l.editedByMerchant ? '<div class="cell-hint">edited by you</div>' : ''}</td>
                  <td>${ai.qtyBefore ?? '—'}</td>
                  <td><input class="input-sm" style="width:70px" type="number" min="0" ${ai.qtyBefore != null ? `max="${ai.qtyBefore}"` : ''} data-f="qtyVisibleRemaining" value="${l.qtyVisibleRemaining ?? ''}" placeholder="?" aria-label="Visible remaining">${ai.qtyVisibleRemaining == null ? '<div class="cell-hint">AI could not tell</div>' : ''}</td>
                  <td><input class="input-sm" style="width:70px" type="number" min="0" ${ai.qtyBefore != null ? `max="${ai.qtyBefore}"` : ''} data-f="qtyDamaged" value="${l.qtyDamaged}" aria-label="Affected quantity"></td>
                  <td><select class="input-sm" data-f="damageLevel" aria-label="Damage level">${lvlOpts(l.damageLevel)}</select></td>
                  <td><strong data-line-loss>${inr(l.lossInr)}</strong>${ai.countsTowardDraft ? '' : '<div class="cell-hint">not counted: needs invoice</div>'}</td>
                  <td><span class="badge ${ai.confidence >= 0.8 ? 'ok' : 'warn'}">${Math.round(ai.confidence * 100)}%</span></td>
                  <td>${flags.length ? flags.map((f) => `<span class="badge danger" style="margin:1px 0;display:inline-block">${esc(FLAG_LABEL[f] || f)}</span>`).join(' ') : '<span class="badge ok">Matches proof</span>'}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="9" class="mute">The AI saw no damaged stock in these photos. Nothing was invented.</td></tr>'}
            </tbody>
          </table>
        </div>
        ${view.unbaselinedLossInr ? `<div class="alert warn" style="margin-top:8px">${inr(view.unbaselinedLossInr)} of damage is on items that are not in your dated stock proof. Upload purchase invoices for these so the insurer can consider them.</div>` : ''}
        <div class="mute" style="font-size:12px;margin-top:6px">${esc(d.notes || '')}</div>
        ${(d.lines || []).length ? `<button type="button" class="btn btn-primary btn-sm" data-save-draft="${esc(c.id)}" style="margin-top:8px">${saved ? 'Save changes to draft' : 'Confirm & save claim draft'}</button>` : ''}
        <div class="alert info" style="margin-top:8px"><strong>Draft only.</strong> Flagged lines go to a human reviewer. The partner insurer makes the final decision; the AI never approves or rejects a claim.</div>
      </div>`;
  }

  function renderDamageScanForm(c) {
    return `
      <form class="damage-scan-form" data-damage-claim="${esc(c.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <h4 style="margin:0">🔥 AI damage re-scan</h4>
            <div class="mute" style="font-size:12.5px">Upload up to 4 photos of the damage. The AI compares them with the stock list you verified when you bought cover.</div>
          </div>
        </div>
        <div class="damage-drop">
          <input class="input" type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required>
          <div class="damage-thumbs" data-thumbs></div>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">${c.aiLossDraft ? 'Re-scan with new photos' : 'Compare with my stock proof'}</button>
      </form>`;
  }

  function renderClaimCard(c, policy) {
    const isShop = policy?.track === 'shop';
    const commonDocumentTypes = [
      'Discharge Summary',
      'Itemized Hospital Bill',
      'Bank Account Proof',
      'FIR / Police Report',
      'Stock / Purchase Invoice',
      'Policyholder ID',
      'Bus / Travel Ticket Confirmation',
      'Emergency / Hospital Treatment Note'
    ];
    const missingDocumentTypes = c.missingDocuments || [];
    const documentTypes = [
      ...missingDocumentTypes,
      ...commonDocumentTypes.filter((type) => !missingDocumentTypes.includes(type))
    ];
    const finalDecision = ['approved', 'rejected', 'settled'].includes(c.status);
    const finalLabel = c.status === 'approved' ? 'Approved' : c.status === 'rejected' ? 'Rejected' : 'Settled';
    const labels = ['Reported', 'Documents', 'Insurer Review', finalLabel];
    const idx = c.status === 'documents_pending' ? 1
      : c.status === 'under_insurer_review' ? 2
        : finalDecision ? 3 : 0;
    const statusClass = c.status === 'rejected' ? 'danger'
      : ['approved', 'settled'].includes(c.status) ? 'ok' : 'cyan';

    return `
      <div class="card claim-card reveal">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <h3 style="margin:0">Claim ${esc(c.claimNumber)}</h3>
            <div class="mute">Incident: ${esc(c.incidentDate)} · Claimed: ${inr(c.claimedAmountInr)}</div>
          </div>
          <span class="badge ${statusClass}">${esc(c.status.replace(/_/g, ' ').toUpperCase())}${c.merchantDraft ? ' · DRAFT CONFIRMED' : ''}</span>
        </div>

        <p style="margin:10px 0">${esc(c.incidentSummary)}</p>

        <div class="stepper">
          ${labels.map((lbl, i) => `<div class="step-pill ${i < idx ? 'done' : i === idx ? 'active' : ''}">${esc(lbl)}</div>`).join('')}
        </div>

        ${c.status === 'approved' ? `
          <div class="alert ok"><strong>Admin decision recorded: Approved.</strong> Check the decision note below for details. This demo record is not a real insurer decision or payment confirmation.</div>
        ` : c.status === 'rejected' ? `
          <div class="alert danger"><strong>Admin decision recorded: Rejected.</strong> Check the decision note below for details. This demo record is not a real insurer decision.</div>
        ` : c.status === 'settled' ? `
          <div class="alert ok"><strong>Claim settled.</strong></div>
        ` : c.missingDocuments?.length ? `
          <div class="alert warn">
            <strong>Missing Required Documents:</strong> ${c.missingDocuments.map((d) => esc(d)).join(', ')}
          </div>
        ` : `
          <div class="alert ok"><strong>Document Checklist Complete:</strong> Ready for partner insurer review.</div>
        `}

        <div class="alert info">
          <strong>Next-Step Guidance:</strong> ${esc(c.aiGuidance || '')}
        </div>
        ${c.decisionNote ? `
          <div class="alert ${c.status === 'rejected' ? 'danger' : 'ok'}">
            <strong>Admin portal decision: ${esc(c.status.toUpperCase())}</strong>
            <div>${esc(c.decisionNote)}</div>
            <div class="mute" style="font-size:12px">Recorded ${esc(c.decisionAt?.slice(0, 19).replace('T', ' ') || '')}. This demo record is not a payment confirmation.</div>
          </div>
        ` : ''}

        ${c.riskSignals ? `
          <div class="risk-box risk-${esc(c.riskSignals.level)}">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
              <strong>Review signals for the insurer</strong>
              <span class="badge ${c.riskSignals.level === 'high' ? 'danger' : c.riskSignals.level === 'medium' ? 'warn' : 'ok'}">${esc(c.riskSignals.label)} · ${Number(c.riskSignals.score)}/100</span>
            </div>
            ${c.riskSignals.signals.length ? `<ul>${c.riskSignals.signals.map((sg) => `<li>${esc(sg.text)} <span class="mute">(+${Number(sg.weight)})</span></li>`).join('')}</ul>` : '<div style="font-size:12.5px;margin-top:4px">The claim matches the policy and the verified stock list.</div>'}
            <div class="mute" style="font-size:11.5px">${esc(c.riskSignals.note)}</div>
          </div>` : ''}
        ${isShop ? `<div class="damage-panel">${renderDamageScanForm(c)}${renderDamageDraft(c.aiLossDraft, c)}</div>` : ''}

        <div class="grid grid-2" style="margin-top:12px">
          <div>
            <h4 style="margin:0 0 8px">Uploaded Documents (${(c.documents || []).length})</h4>
            <div class="mute" style="font-size:12px;margin-bottom:8px">Extracted fields are best-effort text matches, not verified claim facts. Check them against the original file.</div>
            ${(c.documents || []).length ? c.documents.map((d) => `
              <div class="card" style="background:var(--surface-soft);padding:10px;margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <div><strong>${esc(d.documentType)}</strong><div class="mute" style="font-size:11px">${esc(d.extractionMode)}</div></div>
                  ${finalDecision ? '' : `<button type="button" class="btn btn-danger btn-sm" data-remove-claim-document="${esc(d.id)}" data-claim-id="${esc(c.id)}">Remove</button>`}
                </div>
                <div class="mute" style="font-size:12px">${esc(d.fileName)}</div>
                <pre style="margin:6px 0 0;font-size:11.5px;white-space:pre-wrap;color:var(--navy)">${esc(JSON.stringify(d.extractedFields, null, 2))}</pre>
              </div>
            `).join('') : '<p class="mute">No documents uploaded yet.</p>'}
          </div>

          <div>
            <h4 style="margin:0 0 8px">${finalDecision ? 'Claim Documents' : 'Upload Supporting Document'}</h4>
            ${finalDecision ? '<div class="mute">Documents are locked after a decision has been recorded. Contact the insurer if you need to provide additional information.</div>' : `
            <div class="mute" style="font-size:12px;margin-bottom:8px">To replace a file, remove it from Uploaded Documents, then upload the corrected file here.</div>
            <form data-upload-claim="${esc(c.id)}">
              <div class="field">
                <label>Document Type</label>
                <select class="input" name="documentType">
                  ${documentTypes.map((type) => `<option value="${esc(type)}">${esc(type)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Select PDF, Image, or Text File</label>
                <input class="input" type="file" name="document" accept="application/pdf,.pdf,image/*,.txt" required>
              </div>
              <button type="submit" class="btn btn-navy btn-sm">Upload & Extract Fields</button>
            </form>`}
          </div>
        </div>
      </div>
    `;
  }

  async function renderDomainDecisionBox(track, domainName) {
    try {
      const data = await get('/api/claims');
      const policyTracks = new Map((data.policies || []).map((policy) => [policy.id, policy.track]));
      const claims = (data.claims || []).filter((claim) => policyTracks.get(claim.policyId) === track);
      if (!claims.length) return '';

      return `
        <div class="card" style="margin-bottom:18px;border:2px solid var(--cyan)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <h3 style="margin:0">${esc(domainName)} Claim Decision</h3>
            <span class="badge cyan">This account only</span>
          </div>
          <div style="display:grid;gap:8px;margin-top:10px">
            ${claims.slice(0, 3).map((claim) => {
              const status = claim.status === 'approved'
                ? { label: 'APPROVED', tone: 'ok', message: 'Admin recorded approval in this portal.' }
                : claim.status === 'rejected'
                  ? { label: 'REJECTED', tone: 'danger', message: 'Admin recorded rejection in this portal.' }
                  : claim.status === 'settled'
                    ? { label: 'SETTLED', tone: 'ok', message: 'This claim is recorded as settled.' }
                  : claim.status === 'under_insurer_review'
                    ? { label: 'WAITING FOR ADMIN', tone: 'warn', message: 'Your complete claim is waiting for an admin decision.' }
                    : { label: 'DOCUMENTS PENDING', tone: 'warn', message: 'Upload the missing documents to continue.' };
              return `
                <div class="card" style="padding:12px;background:var(--surface-soft)">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <strong>${esc(claim.claimNumber)}</strong>
                    <span class="badge ${status.tone}">${status.label}</span>
                  </div>
                  <div>${esc(status.message)}</div>
                  ${claim.decisionNote ? `<div class="mute"><strong>Admin note:</strong> ${esc(claim.decisionNote)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="claims" style="margin-top:10px">View claim documents</button>
        </div>
      `;
    } catch (err) {
      return `<div class="alert warn" style="margin-bottom:18px"><strong>Claim decision status unavailable:</strong> ${esc(err.message)}</div>`;
    }
  }

  function bindEvents(root, app) {
    document.getElementById('startClaimForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await post('/api/claims', {
          policyId: document.getElementById('clmPolicy').value,
          incidentDate: document.getElementById('clmDate').value,
          claimedAmountInr: Number(document.getElementById('clmAmt').value),
          incidentSummary: document.getElementById('clmDesc').value
        });
        toast('Claim created. Upload supporting documents below.', 'ok');
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-damage-claim]').forEach((form) => {
      const input = form.querySelector('input[type=file]');
      const thumbs = form.querySelector('[data-thumbs]');
      input?.addEventListener('change', () => {
        thumbs.innerHTML = '';
        [...input.files].slice(0, 4).forEach((f) => {
          const img = document.createElement('img');
          img.alt = 'Damage photo preview';
          img.src = URL.createObjectURL(f);
          thumbs.appendChild(img);
        });
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const files = [...(input?.files || [])].slice(0, 4);
        if (!files.length) { toast('Choose at least one photo.', 'error'); return; }
        const fd = new FormData();
        files.forEach((f) => fd.append('photos', f));
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true;
        btn.textContent = 'AI is comparing photos with your stock proof…';
        form.classList.add('is-scanning');
        try {
          const res = await post(`/api/claims/${encodeURIComponent(form.dataset.damageClaim)}/damage-scan`, fd);
          toast(res.draft.mode === 'manual_entry' ? 'AI could not read the damage. See the note.' : 'Draft loss list ready. Check each line.', res.draft.mode === 'manual_entry' ? 'error' : 'ok');
          render(root, app);
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Compare with my stock proof';
          form.classList.remove('is-scanning');
        }
      });
    });

    const LEVEL_PCT = { destroyed: 100, heavy: 75, partial: 40, minor: 15 };
    root.querySelectorAll('[data-draft-claim]').forEach((box) => {
      const recalc = () => {
        let total = 0;
        box.querySelectorAll('tr[data-line]').forEach((tr) => {
          const keep = tr.querySelector('[data-f="include"]').checked;
          tr.classList.toggle('row-removed', !keep);
          const qty = Math.max(0, Number(tr.querySelector('[data-f="qtyDamaged"]').value) || 0);
          const pct = LEVEL_PCT[tr.querySelector('[data-f="damageLevel"]').value] || 0;
          const loss = Math.round(qty * Number(tr.dataset.price) * pct / 100);
          tr.querySelector('[data-line-loss]').textContent = inr(loss);
          if (keep && tr.dataset.counts === '1') total += loss;
        });
        const t = box.querySelector('[data-draft-total]');
        if (t) t.textContent = inr(total);
      };
      box.addEventListener('input', recalc);
      box.addEventListener('change', recalc);
    });
    root.querySelectorAll('[data-save-draft]').forEach((btn) => btn.addEventListener('click', async () => {
      const box = root.querySelector(`[data-draft-claim="${CSS.escape(btn.dataset.saveDraft)}"]`);
      const lines = [...box.querySelectorAll('tr[data-line]')].map((tr) => {
        const rem = tr.querySelector('[data-f="qtyVisibleRemaining"]').value;
        return {
          id: tr.dataset.line,
          include: tr.querySelector('[data-f="include"]').checked,
          qtyDamaged: Number(tr.querySelector('[data-f="qtyDamaged"]').value) || 0,
          qtyVisibleRemaining: rem === '' ? null : Number(rem),
          damageLevel: tr.querySelector('[data-f="damageLevel"]').value
        };
      });
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        await put(`/api/claims/${encodeURIComponent(btn.dataset.saveDraft)}/draft`, { lines });
        toast('Claim draft saved for the insurer. The insurer makes the final decision.', 'ok');
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Confirm & save claim draft';
      }
    }));

    if (document.getElementById('clmPolicy') && root.dataset.focusClaimForm === '1') {
      root.dataset.focusClaimForm = '';
      document.getElementById('startClaimForm')?.scrollIntoView({ block: 'start' });
      document.getElementById('clmDesc')?.focus();
    }

    root.querySelectorAll('[data-upload-claim]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const claimId = form.dataset.uploadClaim;
        const fd = new FormData(form);
        try {
          await post(`/api/claims/${encodeURIComponent(claimId)}/documents`, fd);
          toast('Document uploaded & fields extracted!', 'ok');
          render(root, app);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-remove-claim-document]').forEach((button) => {
      button.addEventListener('click', async () => {
        const documentId = button.dataset.removeClaimDocument;
        const claimId = button.dataset.claimId;
        if (!window.confirm('Remove this uploaded document? You can upload a corrected file afterward.')) return;
        button.disabled = true;
        try {
          await request(`/api/claims/${encodeURIComponent(claimId)}/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
          toast('Document removed. Upload a corrected file if needed.', 'ok');
          render(root, app);
        } catch (err) {
          button.disabled = false;
          toast(err.message, 'error');
        }
      });
    });
  }

  return { render, renderDomainDecisionBox };
})();
