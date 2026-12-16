window.RakshaClaims = (() => {
  const { get, post, esc, inr, toast } = window.RakshaApi;

  async function render(root, app) {
    root.innerHTML = '<div class="card">Loading AI Claim Management…</div>';
    try {
      const data = await get('/api/claims');
      const { t } = window.RakshaI18n;
      const lang = app.lang || 'en';
      const claims = data.claims || [];
      const policies = data.policies || [];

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
                    ? policies.map((p) => `<option value="${esc(p.id)}">${esc(p.policyNumber)} — ${esc(p.title)} (${inr(p.coverageAmountInr)})</option>`).join('')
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
                <textarea class="input" id="clmDesc" rows="3" placeholder="Describe hospitalization, shop damage, or incident details…" required></textarea>
              </div>
              <button type="submit" class="btn btn-primary" ${policies.length ? '' : 'disabled'}>Initiate Claim & Check Requirements</button>
            </form>
          </div>

          <div class="card">
            <h3>How Raksha AI Helps with Claims</h3>
            <div class="alert info" style="margin-top:0">
              <strong>1. Document Extraction:</strong> Upload PDFs, hospital bills, or images. Raksha extracts dates, billed amounts, and hospital names.
            </div>
            <div class="alert warn">
              <strong>2. Missing Paperwork Detection:</strong> Flags missing items from the insurer checklist before submission to avoid rejection delays.
            </div>
            <div class="alert ok">
              <strong>3. Regulatory Boundary:</strong> AI prepares and explains requirements; it <em>never</em> independently approves or rejects insurance claims.
            </div>
          </div>
        </div>

        <div class="grid">
          ${claims.length ? claims.map((c) => renderClaimCard(c)).join('') : '<div class="card"><p class="mute">No claims filed yet. Use the form above to start one.</p></div>'}
        </div>
      `;

      bindEvents(root, app);
    } catch (err) {
      root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
    }
  }

  function renderClaimCard(c) {
    const stages = ['reported', 'documents_pending', 'under_insurer_review', 'settled'];
    const labels = ['Reported', 'Documents', 'Insurer Review', 'Settled'];
    const idx = Math.max(0, stages.indexOf(c.status));

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <h3 style="margin:0">Claim ${esc(c.claimNumber)}</h3>
            <div class="mute">Incident: ${esc(c.incidentDate)} · Claimed: ${inr(c.claimedAmountInr)}</div>
          </div>
          <span class="badge cyan">${esc(c.status.replace(/_/g, ' ').toUpperCase())}</span>
        </div>

        <p style="margin:10px 0">${esc(c.incidentSummary)}</p>

        <div class="stepper">
          ${labels.map((lbl, i) => `<div class="step-pill ${i < idx ? 'done' : i === idx ? 'active' : ''}">${esc(lbl)}</div>`).join('')}
        </div>

        ${c.missingDocuments?.length ? `
          <div class="alert warn">
            <strong>Missing Required Documents:</strong> ${c.missingDocuments.map((d) => esc(d)).join(', ')}
          </div>
        ` : `
          <div class="alert ok"><strong>Document Checklist Complete:</strong> Ready for partner insurer review.</div>
        `}

        <div class="alert info">
          <strong>Next-Step Guidance:</strong> ${esc(c.aiGuidance || '')}
        </div>

        <div class="grid grid-2" style="margin-top:12px">
          <div>
            <h4 style="margin:0 0 8px">Uploaded Documents (${(c.documents || []).length})</h4>
            ${(c.documents || []).length ? c.documents.map((d) => `
              <div class="card" style="background:var(--surface-soft);padding:10px;margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <strong>${esc(d.documentType)}</strong>
                  <span class="badge">${esc(d.extractionMode)}</span>
                </div>
                <div class="mute" style="font-size:12px">${esc(d.fileName)}</div>
                <pre style="margin:6px 0 0;font-size:11.5px;white-space:pre-wrap;color:var(--navy)">${esc(JSON.stringify(d.extractedFields, null, 2))}</pre>
              </div>
            `).join('') : '<p class="mute">No documents uploaded yet.</p>'}
          </div>

          <div>
            <h4 style="margin:0 0 8px">Upload Supporting Document</h4>
            <form data-upload-claim="${esc(c.id)}">
              <div class="field">
                <label>Document Type</label>
                <select class="input" name="documentType">
                  <option value="Discharge Summary">Discharge Summary</option>
                  <option value="Itemized Hospital Bill">Itemized Hospital Bill</option>
                  <option value="Bank Account Proof">Bank Account Proof</option>
                  <option value="FIR / Police Report">FIR / Police Report</option>
                  <option value="Stock / Purchase Invoice">Stock / Purchase Invoice</option>
                  <option value="Policyholder ID">Policyholder ID</option>
                </select>
              </div>
              <div class="field">
                <label>Select PDF, Image, or Text File</label>
                <input class="input" type="file" name="document" accept="application/pdf,.pdf,image/*,.txt" required>
              </div>
              <button type="submit" class="btn btn-navy btn-sm">Upload & Extract Fields</button>
            </form>
          </div>
        </div>
      </div>
    `;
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
  }

  return { render };
})();
