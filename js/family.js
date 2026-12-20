window.RakshaFamily = (() => {
  const { get, post, esc, inr, toast } = window.RakshaApi;
  const { L, familyCopy, speak } = window.RakshaI18n;

  const state = {
    products: [],
    pospSample: null,
    selectedProductId: 'prod_family_bundle',
    chat: [],
    policyAnalysis: null,
    policyUploading: false,
    policyRevision: 0,
    policyUser: null,
    c1: false,
    c2: false,
    listening: false,
    issuedPolicy: null
  };

  async function render(root, app) {
    const policyUser = app.user?.id || null;
    if (state.policyUser !== policyUser) {
      state.policyUser = policyUser;
      state.policyAnalysis = null;
      state.policyUploading = false;
      state.policyRevision += 1;
      state.chat = [];
    }
    if (!state.family || state.familyUser !== (app.user?.id || null)) {
      state.familyUser = app.user?.id || null;
      state.family = { members: [], suggestions: [] };
      try { state.family = await get('/api/family/members'); } catch { /* shown empty */ }
    }
    if (!state.products.length) {
      root.innerHTML = '<div class="card">Loading AI Family Insurance Assistant…</div>';
      try {
        const data = await get('/api/family/products');
        state.products = data.products;
        state.pospSample = data.pospSample;
      } catch (err) {
        root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
        return;
      }
    }

    const { L, familyCopy, speak, t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    const lg = L[lang];
    const copy = familyCopy[lang];
    const selectedProduct = state.products.find((p) => p.id === state.selectedProductId) || state.products[0];
    const claimDecisionBox = await window.RakshaClaims.renderDomainDecisionBox('family', 'Family Coverage');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h1>${esc(copy.title)}</h1>
          <p>${esc(copy.lede)}</p>
        </div>
        <span class="badge ${state.pospSample?.pospVerified ? 'ok' : 'warn'}">
          ${state.pospSample?.pospVerified ? '✓ POSP Certified Merchant' : 'POSP Pending Verification'}
        </span>
      </div>

      ${claimDecisionBox}

      <div class="card" style="margin-bottom:14px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <strong>${esc(t(lang, 'famLangLabel'))}</strong>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${Object.keys(L).map((k) => `
            <button type="button" class="btn btn-sm ${k === lang ? 'btn-navy' : 'btn-secondary'}" data-fam-inline-lang="${k}">
              ${esc(L[k].n)}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="alert ok" style="margin-top:0;margin-bottom:16px">
        ${esc(copy.phone.cert)} · ID: <code>${esc(state.pospSample?.pospCertificateId || 'POSP-PTM-2026-88412')}</code>
      </div>

      <div class="grid grid-asymmetric" style="margin-bottom:18px">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
            <div>
              <h3 style="margin:0">${esc(copy.phone.askRaksha)} (${esc(lg.n)})</h3>
              <div class="mute">${esc(copy.phone.voice)} · English / हिन्दी / ಕನ್ನಡ</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="famSpeakIntroBtn">🔊 ${esc(t(lang, 'famSpeakBtn'))}</button>
          </div>

          <div class="chat-box" id="famChatBox">
            <div class="chat-bubble bot">${esc(lg.hi)}</div>
            ${state.chat.map((m) => `
              <div class="chat-bubble ${m.me ? 'user' : 'bot'}">
                <div>${esc(m.t)}</div>
                ${m.f ? `<div class="alert warn" style="margin-top:6px;padding:6px 10px">${esc(copy.phone.waitingFlag)}</div>` : ''}
                ${!m.me && m.mode ? `<div class="mute" style="font-size:11px;margin-top:4px">Source: ${esc(m.mode === 'live_ai' ? 'Live AI (Policy Grounded)' : 'Grounded Simulator')}</div>` : ''}
              </div>
            `).join('')}
          </div>

          <div class="chip-row">
            ${lg.q.map((q) => `<button type="button" class="chip" data-fam-chip="${esc(q)}">${esc(q)}</button>`).join('')}
          </div>

          <form id="famChatForm" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
            <input class="input" id="famQuestionInput" style="flex:1;min-width:200px" placeholder="${esc(t(lang, 'famAskPlaceholder'))}" required>
            <button type="button" class="btn ${state.listening ? 'btn-acc' : 'btn-secondary'}" id="famMicBtn">
              ${state.listening ? '🎙️ Listening…' : '🎙️ Voice'}
            </button>
            <button type="submit" class="btn btn-primary">${esc(t(lang, 'famAskBtn'))}</button>
          </form>

          <div class="alert info" style="margin-top:12px">
            <strong>Honesty Guarantee:</strong> Kavach answers strictly from approved product terms and uploaded policy PDFs. It never invents coverage or guarantees claim approval.
          </div>
        </div>

        <div class="card">
          <h3>${esc(t(lang, 'famPdfTitle'))}</h3>
          <p class="mute" style="margin-top:0">Upload an insurer policy PDF or TXT summary. Kavach extracts coverage, waiting periods, exclusions, eligibility, and claim checklists.</p>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            <label class="btn btn-secondary" style="flex:1;cursor:pointer;text-align:center;${state.policyUploading ? 'opacity:.6;pointer-events:none' : ''}">
              ${state.policyAnalysis ? 'Replace uploaded policy' : esc(t(lang, 'famPdfUpload'))}
              <input type="file" id="famPdfInput" accept="application/pdf,.pdf,.txt,text/plain" hidden ${state.policyUploading ? 'disabled' : ''}>
            </label>
            ${state.policyAnalysis || state.policyUploading ? `
              <button type="button" class="btn btn-danger btn-sm" id="removePolicyBtn">
                ${state.policyUploading && !state.policyAnalysis ? 'Cancel upload' : 'Remove policy'}
              </button>
            ` : ''}
          </div>
          ${state.policyUploading ? '<div class="alert info" style="margin-top:0">Analyzing the selected policy…</div>' : ''}

          ${state.policyAnalysis ? renderPdfAnalysis(state.policyAnalysis) : `
            <div class="card" style="background:var(--surface-soft);padding:14px">
              <div class="mute">No policy PDF uploaded yet. You can upload any PDF policy wording, and Kavach will ground follow-up chat answers on it.</div>
            </div>
          `}
        </div>
      </div>

      <div class="grid grid-asymmetric">
        <div class="card">
          <h3>Your family</h3>
          <p class="mute" style="margin-top:0">Add who you want to protect. Suggestions are simple rules by age, not AI.</p>
          <form id="famMemberForm" class="fam-form">
            <input class="input" id="famMName" placeholder="Name" maxlength="60" required>
            <select class="input" id="famMRel">${['self', 'spouse', 'child', 'parent', 'sibling', 'other'].map((r) => `<option value="${r}">${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select>
            <input class="input" id="famMAge" type="number" min="0" max="110" placeholder="Age" required>
            <label class="check-row" style="margin:0"><input type="checkbox" id="famMEarns"> Earns</label>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
          ${state.family.members.length ? `<div class="fam-list">${state.family.members.map((m) => `<span class="fam-chip">${esc(m.name)} · ${esc(m.relation)} · ${Number(m.age)}${m.earns ? ' · earns' : ''} <button type="button" aria-label="Remove ${esc(m.name)}" data-fam-del="${esc(m.id)}">×</button></span>`).join('')}</div>` : '<div class="mute" style="margin:8px 0">No family members added yet.</div>'}
          ${state.family.suggestions.length ? `<div class="fam-sugg">${state.family.suggestions.map((sg) => `
            <div class="fam-sugg-row ${sg.warning ? 'warn' : ''}"><div><strong>${esc(sg.title)}</strong><div class="mute" style="font-size:12px">${esc(sg.reason)}</div></div>
            <button type="button" class="btn btn-secondary btn-sm" data-fam-prod="${esc(sg.productId)}">Select</button></div>`).join('')}</div>` : ''}
        </div>

        <div class="card">
          <h3>${esc(t(lang, 'famChoosePlan'))}</h3>
          <div class="grid grid-2" style="margin-top:10px">
            ${state.products.map((p) => `
              <div class="card" style="padding:14px;border:2px solid ${p.id === state.selectedProductId ? 'var(--cyan)' : 'var(--line)'}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <strong>${esc(p.name)}</strong>
                  <span class="badge cyan">${inr(p.basePremiumInr)}/yr</span>
                </div>
                <p class="mute" style="margin:6px 0;font-size:13px">${esc(p.summary)}</p>
                <div class="row-kv"><span>Max Benefit</span><b>${inr(p.coverageAmountInr)}</b></div>
                <div class="row-kv"><span>Illness Wait</span><b>${p.waitingPeriodDays} days</b></div>
                <div class="row-kv"><span>Pre-existing Wait</span><b>${p.preExistingWaitingMonths} months</b></div>
                <button type="button" class="btn btn-sm ${p.id === state.selectedProductId ? 'btn-navy' : 'btn-secondary'}" style="width:100%;margin-top:8px" data-fam-prod="${esc(p.id)}">
                  ${p.id === state.selectedProductId ? 'Selected' : 'Select Plan'}
                </button>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <h3>${esc(t(lang, 'famConsentPay'))}</h3>
          <div class="alert warn" style="margin-top:0">
            <strong>Key Waiting Periods & Exclusions:</strong>
            <p style="margin:4px 0 0">${esc(copy.phone.waiting)}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="famReadAloudBtn" style="margin-top:8px">🔊 ${esc(copy.phone.read)}</button>

          <label class="check-row" style="margin-top:8px">
            <input type="checkbox" id="famC1" ${state.c1 ? 'checked' : ''}>
            <span>${esc(copy.phone.understood)}</span>
          </label>
          <label class="check-row">
            <input type="checkbox" id="famC2" ${state.c2 ? 'checked' : ''}>
            <span>Customer consents to share policy details in ${esc(lg.n)} via SMS/Wallet.</span>
          </label>

          <button type="button" class="btn btn-acc" style="width:100%;margin-top:10px" id="famCheckoutBtn" ${state.c1 && state.c2 ? '' : 'disabled'}>
            Pay ${inr(selectedProduct?.basePremiumInr || 1199)} (${esc(selectedProduct?.name || 'Family Bundle')})
          </button>

          ${state.issuedPolicy ? `
            <div class="alert ok">
              <strong>Policy Issued After Verification ✓</strong><br>
              Policy: <b>${esc(state.issuedPolicy.policyNumber)}</b><br>
              Ref: <code>${esc(state.issuedPolicy.partnerVerificationRef)}</code>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    bindEvents(root, app, selectedProduct, lg, copy);
  }

  function renderPdfAnalysis(a) {
    return `
      <div class="alert ok" style="margin-top:0">
        <strong>Parsed: ${esc(a.filename)}</strong> (${a.characterCount} chars extracted)
      </div>
      <div style="margin-top:10px;display:grid;gap:8px;font-size:13px">
        <div><strong>Coverage Found:</strong><ul style="margin:3px 0 0 18px">${a.summary.coverages.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
        <div><strong>Waiting Periods:</strong><ul style="margin:3px 0 0 18px">${a.summary.waitingPeriods.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
        <div><strong>Exclusions:</strong><ul style="margin:3px 0 0 18px">${a.summary.exclusions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
        <div><strong>Claim Checklist:</strong><ul style="margin:3px 0 0 18px">${a.summary.claimChecklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
        ${a.unavailableSections.length ? `<div class="alert warn"><strong>Unavailable in PDF:</strong> ${esc(a.unavailableSections.join(', '))}</div>` : ''}
      </div>
      ${renderExplainer(a.explainer)}
    `;
  }

  function renderExplainer(x) {
    if (!x) return '';
    if (x.mode !== 'live_ai') {
      return `<div class="alert info" style="margin-top:10px"><strong>Explain in simple words:</strong> ${esc(x.reason || 'Not available.')}</div>`;
    }
    const sec = (title, list, cls) => list && list.length ? `
      <div class="explain-sec ${cls}"><strong>${title}</strong><ul>${list.map((it) => `<li>${esc(it.point)}<div class="quote">“${esc(it.quote)}”</div></li>`).join('')}</ul></div>` : '';
    return `
      <div class="explainer">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
          <h4 style="margin:0">In simple words</h4>
          <span class="badge ok">Live AI · ${esc(x.model || '')}</span>
        </div>
        ${x.oneLine ? `<p style="margin:6px 0">${esc(x.oneLine)}</p>` : ''}
        ${sec('✅ What is covered', x.covered, 'ok')}
        ${sec('❌ What is not covered', x.notCovered, 'no')}
        ${sec('⏳ Waiting periods', x.waitingPeriods, 'wait')}
        ${sec('⚠️ Watch out for', x.watchOut, 'wait')}
        ${sec('📝 How to claim', x.claimSteps, '')}
        ${x.notStated && x.notStated.length ? `<div class="explain-sec"><strong>Not stated in this document</strong><ul>${x.notStated.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
        <div class="mute" style="font-size:11.5px;margin-top:6px">${esc(x.disclaimer)}${x.droppedUnverified ? ` ${x.droppedUnverified} point${x.droppedUnverified === 1 ? '' : 's'} removed because the quote was not found in the document.` : ''}</div>
      </div>`;
  }

  async function askQuestion(question, root, app) {
    const lang = app.lang || 'en';
    const policyRevision = state.policyRevision;
    state.chat.push({ me: true, t: question });
    state.chat.push({ me: false, t: 'Kavach is checking approved policy terms…', pending: true });
    render(root, app);
    const boxPending = document.getElementById('famChatBox');
    if (boxPending) boxPending.scrollTop = boxPending.scrollHeight;

    try {
      const res = await post('/api/family/chat', {
        question,
        lang,
        policyText: state.policyAnalysis?.extractedText || ''
      });
      if (policyRevision !== state.policyRevision) return;
      state.chat.pop();
      state.chat.push({ me: false, t: res.answer, f: res.flagWaitingPeriod, mode: res.mode });
      speak(res.answer, lang);
    } catch (err) {
      if (policyRevision !== state.policyRevision) return;
      state.chat.pop();
      state.chat.push({ me: false, t: `Error: ${err.message}` });
    }
    render(root, app);
    const box = document.getElementById('famChatBox');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function bindEvents(root, app, selectedProduct, lg, copy) {
    document.getElementById('famMemberForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        state.family = await post('/api/family/members', {
          name: document.getElementById('famMName').value,
          relation: document.getElementById('famMRel').value,
          age: Number(document.getElementById('famMAge').value),
          earns: document.getElementById('famMEarns').checked
        });
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    root.querySelectorAll('[data-fam-del]').forEach((b) => b.addEventListener('click', async () => {
      try {
        state.family = await window.RakshaApi.request(`/api/family/members/${encodeURIComponent(b.dataset.famDel)}`, { method: 'DELETE' });
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    }));
    root.querySelectorAll('[data-fam-inline-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.setLanguage(btn.dataset.famInlineLang);
      });
    });

    document.getElementById('famSpeakIntroBtn')?.addEventListener('click', () => speak(lg.hi, app.lang));
    document.getElementById('famReadAloudBtn')?.addEventListener('click', () => speak(copy.phone.waiting, app.lang));

    root.querySelectorAll('[data-fam-chip]').forEach((btn) => {
      btn.addEventListener('click', () => askQuestion(btn.dataset.famChip, root, app));
    });

    document.getElementById('famChatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('famQuestionInput');
      const q = input?.value.trim();
      if (!q) return;
      input.value = '';
      askQuestion(q, root, app);
    });

    document.getElementById('famMicBtn')?.addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        toast('Voice input unavailable in this browser; please type your question or tap a chip.', 'info');
        document.getElementById('famQuestionInput')?.focus();
        return;
      }
      const rec = new SR();
      rec.lang = lg.sp;
      state.listening = true;
      render(root, app);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        state.listening = false;
        if (transcript) askQuestion(transcript, root, app);
        else render(root, app);
      };
      rec.onerror = () => {
        state.listening = false;
        toast('Could not capture voice input; please type your question.', 'error');
        render(root, app);
      };
      rec.start();
    });

    document.getElementById('famPdfInput')?.addEventListener('change', async (e) => {
      const input = e.target;
      const f = input.files?.[0];
      input.value = '';
      if (!f) return;
      const policyRevision = ++state.policyRevision;
      state.policyUploading = true;
      state.chat = [];
      render(root, app);
      try {
        const fd = new FormData();
        fd.append('policyPdf', f);
        fd.append('lang', app.lang || 'en');
        toast('Reading the policy and explaining it in simple words…', 'info');
        const res = await post('/api/family/analyze-policy-pdf', fd);
        if (policyRevision !== state.policyRevision) return;
        state.policyAnalysis = res;
        state.policyUploading = false;
        toast('Policy PDF analyzed! Follow-up answers are now grounded on this document.', 'ok');
        render(root, app);
      } catch (err) {
        if (policyRevision !== state.policyRevision) return;
        state.policyUploading = false;
        render(root, app);
        toast(err.message, 'error');
      }
    });
    document.getElementById('removePolicyBtn')?.addEventListener('click', () => {
      state.policyRevision += 1;
      state.policyAnalysis = null;
      state.policyUploading = false;
      state.chat = [];
      toast('Uploaded policy removed and related chat cleared.', 'info');
      render(root, app);
    });

    root.querySelectorAll('[data-fam-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedProductId = btn.dataset.famProd;
        render(root, app);
      });
    });

    document.getElementById('famC1')?.addEventListener('change', (e) => { state.c1 = e.target.checked; render(root, app); });
    document.getElementById('famC2')?.addEventListener('change', (e) => { state.c2 = e.target.checked; render(root, app); });

    document.getElementById('famCheckoutBtn')?.addEventListener('click', async () => {
      try {
        await post('/api/consent', {
          track: 'family',
          consentType: 'family_waiting_period_and_purchase',
          exclusionsAcknowledged: state.c1,
          dataSharingAgreed: state.c2,
          language: app.lang
        });
        app.openPaymentModal({
          productId: selectedProduct.id,
          productTitle: selectedProduct.name,
          amountInr: selectedProduct.basePremiumInr,
          metadata: { language: app.lang, soldByPosp: state.pospSample?.pospCertificateId },
          onSuccess: (policy) => {
            state.issuedPolicy = policy;
            render(root, app);
          }
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { render };
})();
