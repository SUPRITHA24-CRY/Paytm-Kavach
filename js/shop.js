window.RakshaShop = (() => {
  const { get, post, put, esc, inr, toast } = window.RakshaApi;

  const state = {
    shop: null,
    record: null,
    comparison: null,
    disclaimer: '',
    notes: '',
    previewUrl: '',
    previewType: '',
    capturedFrameBase64: '',
    capturedFrames: [],
    framesTarget: 0,
    framesReady: true,
    framesAnalyzed: 0,
    aiStatus: null,
    salesCheck: null,
    scanning: false,
    selectedPlan: 'fixed',
    planChosen: false,
    payPlan: 'annual',
    c1: false,
    c2: false,
    issuedPolicy: null,
    userId: null,
    askLang: null,
    askQuestion: '',
    askAnswer: null,
    askLoading: false,
    photoPreviews: [],
    scanError: ''
  };

  const ASK_CHIPS = {
    en: ['What is not covered?', 'How do I make a claim?', 'Why is sized cover better than the fixed plan?'],
    hi: ['क्या कवर नहीं है?', 'क्लेम कैसे करें?', 'फिक्स्ड प्लान से यह बेहतर क्यों है?'],
    kn: ['ಏನು ಕವರ್ ಆಗುವುದಿಲ್ಲ?', 'ಕ್ಲೇಮ್ ಹೇಗೆ ಮಾಡುವುದು?', 'ಸ್ಥಿರ ಯೋಜನೆಗಿಂತ ಇದು ಏಕೆ ಉತ್ತಮ?']
  };

  function renderAskCard(aiLive) {
    const lang = state.askLang || 'en';
    const a = state.askAnswer;
    return `
      <div class="card ask-cover reveal" style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <h3 style="margin:0">💬 Ask about this cover</h3>
          <div class="seg" role="group" aria-label="Answer language">
            ${[['en', 'EN'], ['hi', 'हिन्दी'], ['kn', 'ಕನ್ನಡ']].map(([k, l]) => `<button type="button" data-ask-lang="${k}" aria-pressed="${lang === k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="mute" style="font-size:12.5px;margin:4px 0 8px">${aiLive ? 'Answers come from the live AI, grounded only on this cover and your stock list.' : 'AI key not set: answers come from the approved policy FAQ, not the AI.'}</div>
        <div class="chip-row">${ASK_CHIPS[lang].map((q) => `<button type="button" class="chip" data-ask-chip="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <form id="shopAskForm" style="display:flex;gap:8px;margin-top:8px">
          <input class="input" id="shopAskInput" placeholder="Type your question" value="${esc(state.askQuestion)}" maxlength="300" style="flex:1">
          <button type="submit" class="btn btn-navy btn-sm" ${state.askLoading ? 'disabled' : ''}>${state.askLoading ? 'Thinking…' : 'Ask'}</button>
        </form>
        ${state.askLoading ? '<div class="typing-dots" aria-label="Thinking"><span></span><span></span><span></span></div>' : ''}
        ${a ? `
          <div class="chat-bubble bot ask-answer reveal" style="margin-top:10px;max-width:100%">
            <div>${esc(a.answer)}</div>
            ${a.flagWaitingPeriod ? '<div class="alert warn" style="margin-top:6px;padding:5px 9px;font-size:12px">An exclusion or limit applies</div>' : ''}
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;gap:8px">
              <span class="badge ${a.mode === 'live_ai' ? 'ok' : 'warn'}">${a.mode === 'live_ai' ? 'Live AI answer' : 'Approved FAQ answer · not AI'}</span>
              <button type="button" class="btn btn-secondary btn-sm" id="shopAskSpeak">🔊 Listen</button>
            </div>
          </div>` : ''}
      </div>`;
  }

  async function render(root, app) {
    const uid = app.user?.id || null;
    if (state.userId !== uid) {
      Object.assign(state, { photoPreviews: [], scanError: '', shop: null, record: null, comparison: null, notes: '', disclaimer: '', salesCheck: null, issuedPolicy: null, c1: false, c2: false, previewUrl: '', previewType: '', capturedFrames: [], framesReady: true, askAnswer: null, askQuestion: '', selectedPlan: 'fixed', planChosen: false });
      state.userId = uid;
    }
    if (!state.askLang) state.askLang = app.lang || 'en';
    if (!state.shop) {
      root.innerHTML = '<div class="card">Loading AI Shop Insurance…</div>';
      try {
        const data = await get('/api/shop/overview');
        state.shop = data.shop;
        state.record = data.latestInventory;
        state.aiStatus = data.aiStatus || null;
        state.salesCheck = data.salesCheck || null;
        state.sales = data.sales || null;
        state.comparison = data.comparison || computeComparison(state.record?.totalValuationInr || 0);
      } catch (err) {
        root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
        return;
      }
    }

    const { t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    const rec = state.record;
    const cmp = state.comparison;
    if (!state.planChosen) state.selectedPlan = ['fixed', 'ai'].includes(cmp.recommendedPlan) ? cmp.recommendedPlan : 'fixed';
    const items = rec?.items || [];
    const totalVal = items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unitPriceInr || 0), 0);
    const chosen = state.selectedPlan === 'ai' ? cmp.aiSized : cmp.fixedPlan;
    const aiLive = Boolean(state.aiStatus?.live);
    const mode = rec?.analysisMode;
    const modeBadge = mode === 'live_ai'
      ? { cls: 'ok', text: `Live AI scan · model ${rec?.aiModel || state.aiStatus?.model || 'unknown'}` }
      : mode === 'manual_entry'
        ? { cls: 'warn', text: rec?.aiError ? 'AI scan failed · manual entry' : 'Manual entry' }
        : { cls: 'warn', text: aiLive ? 'Sample data (not an AI scan)' : 'Simulation Mode · sample data, no AI key set' };
    const canPayAi = Boolean(rec?.isUserVerified) && items.length > 0 && totalVal > 0 && !state.salesCheck?.needsReview;
    const payReady = state.c1 && state.c2 && (state.selectedPlan === 'fixed' || canPayAi);
    const sc = state.salesCheck;
    const scCls = !sc ? 'info' : sc.status === 'within' ? 'ok' : sc.status === 'high' ? 'danger' : 'warn';
    const averagePaymentInr = state.sales?.paymentsLast30
      ? Math.round(state.sales.last30Inr / state.sales.paymentsLast30)
      : null;
    const salesTrendSummary = !state.sales ? ''
      : state.sales.trendPct > 0
        ? `Sales increased ${state.sales.trendPct}% (${inr(state.sales.last30Inr - state.sales.prev30Inr)} more than the previous 30 days).`
        : state.sales.trendPct < 0
          ? `Sales decreased ${Math.abs(state.sales.trendPct)}% (${inr(state.sales.prev30Inr - state.sales.last30Inr)} less than the previous 30 days).`
          : 'Sales were unchanged from the previous 30 days.';
    const claimDecisionBox = await window.RakshaClaims.renderDomainDecisionBox('shop', 'Shop Insurance');

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h1>${esc(t(lang, 'shopTitle'))}</h1>
          <p>${esc(t(lang, 'shopSub'))}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <span class="badge ${aiLive ? 'ok' : 'warn'}">${aiLive ? `AI: ${esc(state.aiStatus.modeLabel)}` : 'AI key not set'}</span>
          ${rec ? `<span class="badge ${modeBadge.cls}">${esc(modeBadge.text)}</span>` : ''}
        </div>
      </div>

      ${claimDecisionBox}

      <div class="grid grid-asymmetric" style="margin-bottom:18px">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div>
              <h3 style="margin:0">${esc(state.shop.shopName)}</h3>
              <div class="mute">${esc(state.shop.category)} · ${esc(state.shop.city)} · Paytm sales, last 30 days: ${inr(state.sales?.last30Inr || state.shop.monthlyVolumeInr)}</div>
            </div>
            <span class="badge ${rec?.isUserVerified ? 'ok' : 'warn'}">
              ${rec?.isUserVerified ? 'Merchant Verified Stock' : 'Unverified Estimate — Review Needed'}
            </span>
          </div>

          <div class="media-stage" id="shopMediaStage">
            ${state.photoPreviews.length > 1
              ? `<div class="photo-grid">${state.photoPreviews.map((u, i) => `<img src="${esc(u)}" alt="Shop photo ${i + 1}">`).join('')}</div>`
              : state.previewUrl
              ? (state.previewType.startsWith('video/')
                ? `<video id="shopVideoPreview" src="${esc(state.previewUrl)}" controls muted playsinline></video>`
                : `<img src="${esc(state.previewUrl)}" alt="Uploaded shop preview">`)
              : `<div style="text-align:center;color:#cfe9ff;padding:28px">
                  <div style="font-size:28px;margin-bottom:6px">🏪</div>
                  <strong>Upload a 20–30s shop video, or up to 8 shop photos</strong>
                  <div style="font-size:12.5px;opacity:0.85;margin-top:4px">Supports JPG, PNG, WEBP, MP4, WebM up to 25 MB. 8 video frames are taken on this device and sent to the AI in one request.</div>
                </div>`}
            ${state.scanning ? '<div class="scan-beam"></div>' : ''}
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
            <label class="btn btn-primary" style="cursor:pointer">
              ${esc(t(lang, 'uploadMediaBtn'))}
              <input type="file" id="shopMediaInput" accept="image/*,video/*" multiple hidden>
            </label>
            ${aiLive ? '' : `<button type="button" class="btn btn-secondary" id="shopSampleBtn">${esc(t(lang, 'sampleScanBtn'))}</button>`}
            <button type="button" class="btn btn-navy" id="shopAnalyzeBtn" ${state.previewUrl && state.framesReady && !state.scanning ? '' : 'disabled'}>
              ${state.scanning
                ? 'AI is scanning your shop…'
                : (!state.framesReady
                  ? (state.framesTarget ? `Preparing video frames ${state.capturedFrames.length}/${state.framesTarget}…` : 'Preparing photos…')
                  : esc(t(lang, 'analyzeMediaBtn')))}
            </button>
          </div>

          ${state.previewType.startsWith('video/') && state.framesReady && state.capturedFrames.length
            ? `<div class="filmstrip ${state.scanning ? 'is-scanning' : ''}">${state.capturedFrames.map((f, i) => `<img src="${esc(f)}" alt="Frame ${i + 1}" style="--i:${i}">`).join('')}</div>
               <div class="mute" style="margin-top:6px;font-size:12.5px">${state.capturedFrames.length} frames taken on this device from across the video. Nothing is uploaded until you tap Analyze.</div>`
            : ''}
          ${state.scanError || rec?.aiError
            ? `<div class="alert danger" id="shopAiError"><strong>AI scan did not work.</strong> ${esc(state.scanError || rec.aiError)}<div style="margin-top:6px">No sample stock was used. <button type="button" class="btn btn-secondary btn-sm" id="shopManualBtn">Enter stock manually</button></div></div>`
            : ''}
          ${mode === 'live_ai' && rec?.aiModel
            ? `<div class="alert ok scan-meta"><strong>Live AI result</strong> · model <code>${esc(rec.aiModel)}</code> · ${Number(rec.imagesAnalyzed) || 0} ${rec.imageSource === 'photos' ? 'photo' : 'video frame'}${Number(rec.imagesAnalyzed) === 1 ? '' : 's'} in one request${rec.scannedAt ? ` · ${esc(new Date(rec.scannedAt).toLocaleString('en-IN'))}` : ''}</div>`
            : ''}
          ${state.notes ? `<div class="alert info">${esc(state.notes)}</div>` : ''}
          <div class="alert warn">
            <strong>Accuracy Safeguard:</strong> ${esc(state.disclaimer || 'AI stock detection provides preliminary estimates only. Always verify quantities and unit prices manually before purchasing insurance.')}
          </div>
        </div>

        <div class="card">
          <h3>Personalized Coverage Recommendation</h3>
          <div style="display:flex;gap:8px;margin:10px 0">
            <button type="button" class="btn btn-sm ${state.selectedPlan === 'ai' ? 'btn-navy' : 'btn-secondary'}" style="flex:1" data-select-plan="ai">
              AI-Sized Cover
            </button>
            <button type="button" class="btn btn-sm ${state.selectedPlan === 'fixed' ? 'btn-navy' : 'btn-secondary'}" style="flex:1" data-select-plan="fixed">
              Fixed ₹2L Plan
            </button>
          </div>

          <div id="shopQuotePanel">${renderQuotePanel(cmp, sc, totalVal, rec)}</div>

          <div class="alert info">
            <strong>Exclusions & Limitations:</strong>
            <ul style="margin:6px 0 0 18px;padding:0">
              ${cmp.exclusions.map((ex) => `<li>${esc(ex)}</li>`).join('')}
            </ul>
          </div>

          <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
            <label class="check-row">
              <input type="checkbox" id="shopC1" ${state.c1 ? 'checked' : ''}>
              <span>I have reviewed the exclusions (no coverage for theft without forced entry or stock outside this shop).</span>
            </label>
            <label class="check-row">
              <input type="checkbox" id="shopC2" ${state.c2 ? 'checked' : ''}>
              <span>I verify the edited inventory values and consent to share stock proof with the partner insurer (DPDP log).</span>
            </label>
            ${state.selectedPlan === 'ai' && rec?.isUserVerified && state.salesCheck?.needsReview
              ? '<div class="alert danger" id="shopVerifyHint" style="margin:6px 0">This stock value is far above what your Paytm sales suggest, so it goes to a reviewer before cover can be bought. Correct any wrong quantities and save again.</div>'
              : state.selectedPlan === 'ai' && !canPayAi
              ? `<div class="alert warn" id="shopVerifyHint" style="margin:6px 0">Check the stock list below, then tap <b>Save & Verify Inventory</b> before paying.</div>`
              : '<div id="shopVerifyHint"></div>'}
            <div class="pay-plan" role="radiogroup" aria-label="How to pay">
              <label class="pay-opt ${state.payPlan === 'annual' ? 'on' : ''}"><input type="radio" name="payPlan" value="annual" ${state.payPlan === 'annual' ? 'checked' : ''}><span><b>Pay once</b><br>${inr(chosen.annualPremiumInr)} for the year</span></label>
              <label class="pay-opt ${state.payPlan === 'soundbox_daily' ? 'on' : ''}"><input type="radio" name="payPlan" value="soundbox_daily" ${state.payPlan === 'soundbox_daily' ? 'checked' : ''}><span><b>Daily from Soundbox</b><br>≈ ₹${(Math.ceil(chosen.annualPremiumInr / 365 * 100) / 100).toFixed(2)} a day from your collections</span></label>
            </div>
            <button type="button" class="btn btn-acc" style="width:100%;margin-top:6px" id="shopCheckoutBtn" ${payReady ? '' : 'disabled'}>
              Proceed to Payment (<span id="shopPayAmt">${inr(chosen.annualPremiumInr)}</span>)
            </button>
          </div>

          ${state.issuedPolicy ? `
            <div class="alert ok" style="margin-top:12px">
              <strong>Policy Issued After Verification ✓</strong><br>
              Policy: <b>${esc(state.issuedPolicy.policyNumber)}</b> · Cover: <b>${inr(state.issuedPolicy.coverageAmountInr)}</b><br>
              Ref: <code>${esc(state.issuedPolicy.partnerVerificationRef)}</code>
              <div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" data-go="wallet">Open in Wallet</button> <button type="button" class="btn btn-secondary btn-sm" data-go="claims">Start a claim</button></div>
            </div>
          ` : ''}
          ${renderAskCard(aiLive)}
        </div>
      </div>

      ${state.sales ? `
      <div class="card" style="margin-bottom:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <h3 style="margin:0">Soundbox sales, last ${state.sales.days} days</h3>
          <span class="badge cyan">Used for the stock check</span>
        </div>
        ${window.RakshaCharts.salesSummary(state.sales)}
        ${window.RakshaCharts.salesChart(state.sales)}
        ${state.salesCheck ? `
          <div class="alert ${scCls}" style="margin-top:12px">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
              <strong>What this means for your stock</strong>
              <span class="badge ${scCls}">${esc(state.salesCheck.statusLabel || state.salesCheck.status)}</span>
            </div>
            <div style="margin-top:5px">${esc(state.salesCheck.message)}</div>
            <div class="mute" style="font-size:11.5px;margin-top:5px">
              ${esc(salesTrendSummary)}
              ${averagePaymentInr != null ? `Average payment: ${inr(averagePaymentInr)} across ${Number(state.sales.paymentsLast30).toLocaleString('en-IN')} payments in 30 days. ` : ''}
              This is a demo plausibility check against sales, not proof of stock value or claim approval.
            </div>
          </div>
        ` : ''}
      </div>` : ''}

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <h3 style="margin:0">${esc(t(lang, 'invTableTitle'))}</h3>
            <div class="mute">Check every line. Rows the AI is unsure about are highlighted. "~" means an estimated count, "est." an estimated price. Edit, then tap Save & Verify.</div>
            ${items.length ? `<div class="source-legend">${sourceCounts(items)}</div>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <strong style="font-size:18px;color:var(--navy)">Total: <span id="shopTotalVal">${inr(totalVal)}</span></strong>
            <button type="button" class="btn btn-secondary btn-sm" id="shopAddItemBtn">+ Add Item</button>
            <button type="button" class="btn btn-primary btn-sm" id="shopSaveInvBtn">Save & Verify Inventory</button>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Unit Price (₹)</th>
                <th>Line Total</th>
                <th>AI Confidence</th>
                <th>Source</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="shopInvBody" class="${state.freshRows ? 'fresh' : ''}">
              ${items.map((it, idx) => renderItemRow(it, idx)).join('')}
            </tbody>
          </table>
          ${items.length === 0 ? '<div class="mute" style="padding:14px">No stock items yet. Run a scan or tap “+ Add Item”.</div>' : ''}
        </div>
      </div>
    `;

    state.freshRows = false;
    bindEvents(root, app, chosen);
  }

  // The cover comparison and sales check. Every figure comes from the server's
  // calculation (/api/shop/quote), so editing the stock list re-prices it live.
  function renderQuotePanel(cmp, sc, totalVal, rec) {
    const ai = cmp.aiSized;
    const fx = cmp.fixedPlan;
    const pick = state.selectedPlan;
    const recommendedPlan = cmp.recommendedPlan === null
      ? null
      : cmp.recommendedPlan || (cmp.underInsured ? 'ai' : 'fixed');
    const stockValue = cmp.estimatedStockValueInr ?? totalVal;
    const extraFixedCover = Math.max(0, fx.sumInsuredInr - ai.sumInsuredInr);
    const scCls = !sc ? 'info' : sc.status === 'within' ? 'ok' : sc.status === 'no_data' || sc.status === 'no_stock' ? 'info' : sc.status === 'high' ? 'danger' : 'warn';
    const cell = (v, plan) => `<td class="${pick === plan ? 'is-picked' : ''}">${v}</td>`;
    return `
      <div class="alert ${scCls} sales-check">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
          <strong>Paytm sales check</strong>
          ${sc ? `<span class="badge ${scCls === 'info' ? 'cyan' : scCls}">${esc(sc.statusLabel || sc.status)}</span>` : ''}
        </div>
        <div style="margin-top:4px">${esc(sc ? sc.message : 'Scan your shop to compare the stock value with your Paytm sales.')}</div>
        ${sc && sc.monthlyVolumeInr ? `
          <table class="calc-table">
            <tr><td>Estimated stock value</td><td>${inr(sc.stockValueInr)}</td></tr>
            <tr><td>Paytm sales, last 30 days</td><td>${inr(sc.monthlyVolumeInr)}${sc.trendPct != null ? `<br><span class="mute">${sc.trendPct >= 0 ? '▲' : '▼'} ${Math.abs(sc.trendPct)}% vs month before</span>` : ''}</td></tr>
            <tr><td>Average daily sales (÷ 30)</td><td>${inr(sc.dailySalesInr)}</td></tr>
            <tr><td>Stock held, in days of sales</td><td><b>${sc.stockDays} days</b></td></tr>
            <tr><td>Expected for a ${esc(sc.shopType)}</td><td>${sc.bandDaysLow}–${sc.bandDaysHigh} days<br><span class="mute">${inr(sc.expectedLowInr)} – ${inr(sc.expectedHighInr)}</span></td></tr>
          </table>
          <div class="mute" style="font-size:11.5px;margin-top:4px">${esc(sc.basis)}</div>` : ''}
      </div>

      <div class="recommend ${cmp.underInsured ? 'ai' : 'either'}">
        <strong>Recommendation:</strong>
        ${!(stockValue > 0)
          ? 'Scan or enter your stock first.'
          : recommendedPlan === 'fixed'
            ? `Your estimated stock (${inr(stockValue)}) fits both plans. Fixed gives ${inr(extraFixedCover)} more maximum cover than AI-sized for the same ${inr(fx.annualPremiumInr)}/yr minimum premium, so Fixed is the better fit at this stock value.`
            : recommendedPlan === 'tie'
              ? `Both plans provide the same maximum cover (${inr(fx.sumInsuredInr)}) for the same premium. Compare their policy terms and exclusions before choosing.`
              : `Choose <b>AI-sized cover of ${inr(ai.sumInsuredInr)}</b>. The fixed plan leaves ${inr(cmp.underInsuredGapInr)} of your estimated stock uncovered. AI-sized costs ${inr(Math.max(0, ai.annualPremiumInr - fx.annualPremiumInr))} more per year.`}
      </div>
      <div class="mute" style="font-size:12px;margin:4px 0 6px"><b>Estimated stock value:</b> ${inr(stockValue)}</div>
      <table class="calc-table plan-compare">
        <thead><tr><th></th><th class="${pick === 'fixed' ? 'is-picked' : ''}">A. Fixed plan ${recommendedPlan === 'fixed' ? '<div class="cell-hint">recommended</div>' : ''}</th><th class="${pick === 'ai' ? 'is-picked' : ''}">B. AI-sized ${recommendedPlan === 'ai' ? '<div class="cell-hint">recommended</div>' : ''}</th></tr></thead>
        <tbody>
          <tr><td>Maximum cover</td>${cell(inr(fx.sumInsuredInr), 'fixed')}${cell(inr(ai.sumInsuredInr), 'ai')}</tr>
          <tr><td>Cover above estimated stock</td>${cell(inr(fx.extraCoverAboveStockInr || 0), 'fixed')}${cell(inr(ai.extraCoverAboveStockInr || 0), 'ai')}</tr>
          <tr><td>Indicative premium</td>${cell(`${inr(fx.annualPremiumInr)}/yr`, 'fixed')}${cell(`${inr(ai.annualPremiumInr)}/yr`, 'ai')}</tr>
          <tr><td>Stock left uncovered</td>${cell(cmp.underInsuredGapInr > 0 ? `<span class="warn-text">${inr(cmp.underInsuredGapInr)}</span>` : '₹0', 'fixed')}${cell('₹0', 'ai')}</tr>
          <tr><td>Estimated stock covered</td>${cell(`${fx.coverageRatioPct}%`, 'fixed')}${cell(`${ai.coverageRatioPct}%`, 'ai')}</tr>
        </tbody>
      </table>
      ${fx.annualPremiumInr === ai.annualPremiumInr ? `<div class="alert info"><strong>Why the price is the same:</strong> Both premiums hit the ₹${inr(fx.annualPremiumInr)} minimum. ${extraFixedCover ? `The Fixed plan provides ${inr(extraFixedCover)} more maximum cover for this stock estimate.` : 'Both plans provide the same maximum cover for this stock estimate.'}</div>` : ''}
      ${cmp.pricingBasis ? `<div class="mute" style="font-size:11.5px;margin:4px 0">${esc(cmp.pricingBasis)}</div>` : ''}
      <div class="mute" style="font-size:12px;margin:2px 0 8px"><b>${esc(cmp.premiumNote || '')}</b></div>

      ${cmp.underInsuranceWarning ? `<div class="alert danger"><strong>Under-insurance warning:</strong> ${esc(cmp.underInsuranceWarning)}</div>` : ''}

      ${cmp.underInsured ? `
        <div class="alert warn example-loss">
          <strong>Illustration: a ${inr(cmp.exampleLossInr)} covered loss</strong>
          <div class="payout-bars">
            <div><span>Fixed ${inr(fx.sumInsuredInr)}</span><div class="bar"><i style="width:${fx.payoutSharePct ?? 100}%"></i></div><b>≈ ${inr(fx.payoutOnExampleLossInr)}</b></div>
            <div><span>AI-sized ${inr(ai.sumInsuredInr)}</span><div class="bar ok"><i style="width:${ai.payoutSharePct ?? 100}%"></i></div><b>≈ ${inr(ai.payoutOnExampleLossInr)}</b></div>
          </div>
          <div class="mute" style="font-size:11.5px;margin-top:4px">Illustrative proportional payout, capped by the insured amount. ${esc(cmp.exampleNote || '')}</div>
        </div>
      ` : stockValue > 0 ? `
        <div class="alert info example-loss">
          <strong>Maximum cover limit (not a promised payout)</strong>
          <div class="payout-bars">
            <div><span>Fixed plan</span><div class="bar"><i style="width:${Math.round((fx.sumInsuredInr / Math.max(fx.sumInsuredInr, ai.sumInsuredInr)) * 100)}%"></i></div><b>${inr(fx.sumInsuredInr)}</b></div>
            <div><span>AI-sized</span><div class="bar ok"><i style="width:${Math.round((ai.sumInsuredInr / Math.max(fx.sumInsuredInr, ai.sumInsuredInr)) * 100)}%"></i></div><b>${inr(ai.sumInsuredInr)}</b></div>
          </div>
          <div class="mute" style="font-size:11.5px;margin-top:4px">Both plans cover your current estimated stock. The larger limit is extra headroom, not a guaranteed claim payment. Actual payouts depend on policy terms and insurer assessment.</div>
        </div>
      ` : ''}
      <div class="row-kv"><span>Stock Fingerprint</span><code>${esc(rec?.videoFingerprint || 'pending')}</code></div>`;
  }

  let quoteTimer = null;
  let quoteSeq = 0;
  // Re-prices the comparison and sales check from the server while editing.
  function scheduleQuote(totalValuationInr) {
    clearTimeout(quoteTimer);
    quoteTimer = setTimeout(async () => {
      const seq = ++quoteSeq;
      try {
        const res = await post('/api/shop/quote', { totalValuationInr });
        if (seq !== quoteSeq) return;
        state.comparison = res.comparison;
        state.salesCheck = res.salesCheck;
        if (!state.planChosen && ['fixed', 'ai'].includes(res.comparison.recommendedPlan)) {
          state.selectedPlan = res.comparison.recommendedPlan;
          document.querySelectorAll('[data-select-plan]').forEach((btn) => {
            const selected = btn.dataset.selectPlan === state.selectedPlan;
            btn.classList.toggle('btn-navy', selected);
            btn.classList.toggle('btn-secondary', !selected);
          });
        }
        const panel = document.getElementById('shopQuotePanel');
        if (panel) panel.innerHTML = renderQuotePanel(res.comparison, res.salesCheck, totalValuationInr, state.record);
        const chosen = state.selectedPlan === 'ai' ? res.comparison.aiSized : res.comparison.fixedPlan;
        const amt = document.getElementById('shopPayAmt');
        if (amt) amt.textContent = inr(chosen.annualPremiumInr);
      } catch (err) {
        toast(err.message, 'error');
      }
    }, 250);
  }

  const SOURCE_BADGE = {
    ai: { cls: 'ok', text: 'Live AI' },
    edited: { cls: 'info', text: 'AI · edited' },
    manual: { cls: 'navy', text: 'Manual' },
    sample: { cls: 'warn', text: 'Sample' }
  };

  function sourceCounts(items) {
    const counts = {};
    items.forEach((it) => { const k = it.source || 'manual'; counts[k] = (counts[k] || 0) + 1; });
    return Object.entries(counts)
      .map(([k, n]) => `<span class="badge ${(SOURCE_BADGE[k] || SOURCE_BADGE.manual).cls}">${n} ${esc((SOURCE_BADGE[k] || SOURCE_BADGE.manual).text)}</span>`)
      .join(' ');
  }

  function renderItemRow(it, idx) {
    const src = it.source || 'manual';
    const fromAi = src === 'ai' || src === 'edited';
    const conf = Number(it.confidence);
    const low = fromAi && conf < 0.6;
    const approx = fromAi && !it.qtyIsExact;
    const range = approx && it.qtyLow && it.qtyHigh && (it.qtyLow !== it.qtyHigh) ? `AI range ${it.qtyLow}–${it.qtyHigh}` : (approx ? 'AI estimate' : '');
    const tip = [
      low ? 'Low AI confidence: please check this line' : '',
      it.uncertainty ? `AI note: ${it.uncertainty}` : '',
      it.aiOriginal ? `AI said: ${it.aiOriginal.qty} × ₹${it.aiOriginal.unitPriceInr}` : ''
    ].filter(Boolean).join(' · ');
    const b = SOURCE_BADGE[src] || SOURCE_BADGE.manual;
    return `
      <tr class="row-in ${low ? 'row-low' : ''}" style="--i:${idx}" data-row-idx="${idx}" ${tip ? `title="${esc(tip)}"` : ''}>
        <td><input class="input-sm" data-field="name" value="${esc(it.name)}" aria-label="Item name"></td>
        <td><input class="input-sm" data-field="category" value="${esc(it.category)}" aria-label="Category"></td>
        <td>
          <div class="qty-cell">${approx ? '<span class="approx" title="Estimated count">~</span>' : ''}<input class="input-sm" style="width:78px" type="number" min="0" data-field="qty" value="${Number(it.qty)}" aria-label="Quantity"></div>
          ${range ? `<div class="cell-hint">${esc(range)}</div>` : ''}
        </td>
        <td>
          <input class="input-sm" style="width:100px" type="number" min="0" data-field="unitPriceInr" value="${Number(it.unitPriceInr)}" aria-label="Unit price">
          ${fromAi && it.priceMissing ? '<div class="cell-hint warn-text">AI gave no price: enter one</div>' : fromAi && it.priceIsEstimate !== false ? '<div class="cell-hint">est. typical price</div>' : ''}
        </td>
        <td><strong data-line-total>${inr(Number(it.qty) * Number(it.unitPriceInr))}</strong></td>
        <td>${fromAi
          ? `<span class="badge ${conf >= 0.85 ? 'ok' : 'warn'}">${Math.round(conf * 100)}%${low ? ' · check' : ''}</span>${it.confidenceReported === false ? '<div class="cell-hint">not reported</div>' : ''}`
          : `<span class="mute">${src === 'sample' ? 'sample' : '—'}</span>`}</td>
        <td><span class="badge ${b.cls}" data-source-badge>${esc(b.text)}</span></td>
        <td><button type="button" class="btn btn-danger btn-sm" data-del-item="${idx}">Remove</button></td>
      </tr>`;
  }

  // Shrinks a photo to at most 1280px as JPEG on the device, so 8 phone photos
  // fit in one AI request.
  function downscaleImage(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          resolve(blob ? new File([blob], (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file);
        }, 'image/jpeg', 0.8);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  function refreshTotals() {
    if (!state.record) return;
    const grand = state.record.items.reduce((sum, r) => sum + Number(r.qty) * Number(r.unitPriceInr), 0);
    ['shopTotalVal', 'shopTotalVal2'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = inr(grand);
    });
    scheduleQuote(grand);
  }

  function startManualEntry(root, app) {
    if (!state.record) {
      state.record = { id: null, items: [], analysisMode: 'manual_entry', isUserVerified: false, aiError: state.scanError || null };
    }
    state.record.items.push({ id: `itm_manual_${Date.now()}`, name: 'New Stock Item', category: 'Other', qty: 1, unitPriceInr: 0, totalInr: 0, confidence: 1, source: 'manual' });
    state.record.isUserVerified = false;
    render(root, app);
  }

  function computeComparison(totalValuationInr) {
    const roundedSum = Math.max(100000, Math.ceil(totalValuationInr / 50000) * 50000);
    const aiPremium = Math.max(999, Math.round(roundedSum * 0.0037));
    const fixedSum = 200000;
    const fixedPremium = 999;
    const value = Math.max(0, Number(totalValuationInr) || 0);
    const exampleLossInr = Math.min(100000, value);
    const payoutShare = (sumInsured) => (value > 0 ? Math.min(1, sumInsured / value) : 1);
    const payoutOnExampleLoss = (sumInsured) => Math.min(sumInsured, Math.round(exampleLossInr * payoutShare(sumInsured)));
    const underinsuredGapInr = Math.max(0, value - fixedSum);
    const recommendedPlan = value <= 0
      ? null
      : underinsuredGapInr > 0
        ? 'ai'
        : fixedSum > roundedSum && fixedPremium <= aiPremium
          ? 'fixed'
          : fixedSum === roundedSum && fixedPremium === aiPremium
            ? 'tie'
            : 'ai';
    return {
      estimatedStockValueInr: value,
      recommendedCoverInr: roundedSum,
      underInsured: underinsuredGapInr > 0,
      underInsuredGapInr: underinsuredGapInr,
      recommendedPlan,
      exampleLossInr,
      aiSized: {
        productId: 'prod_shop_ai',
        name: 'Kavach Dukandar AI-Sized Cover',
        sumInsuredInr: roundedSum,
        annualPremiumInr: aiPremium,
        dailyCostInr: Number((aiPremium / 365).toFixed(1)),
        extraCoverAboveStockInr: Math.max(0, roundedSum - value),
        coverageRatioPct: value > 0 ? Math.min(100, Math.round((roundedSum / value) * 100)) : 100,
        payoutSharePct: Math.round(payoutShare(roundedSum) * 100),
        payoutOnExampleLossInr: payoutOnExampleLoss(roundedSum)
      },
      fixedPlan: {
        productId: 'prod_shop_fixed',
        name: 'Kavach Dukandar Fixed Starter Plan',
        sumInsuredInr: fixedSum,
        annualPremiumInr: fixedPremium,
        dailyCostInr: Number((fixedPremium / 365).toFixed(1)),
        extraCoverAboveStockInr: Math.max(0, fixedSum - value),
        coverageRatioPct: value > 0 ? Math.min(100, Math.round((fixedSum / value) * 100)) : 100,
        payoutSharePct: Math.round(payoutShare(fixedSum) * 100),
        payoutOnExampleLossInr: payoutOnExampleLoss(fixedSum),
        underinsuredGapInr
      },
      pricingBasis: 'AI-sized cover is rounded up to the next ₹50,000 (minimum ₹1,00,000). Premium is 0.37% of cover, minimum ₹999/year.',
      premiumNote: 'Indicative demo pricing; the partner insurer sets the final price and cover.',
      exampleNote: 'Illustrative calculation only, capped by the estimated stock value. Actual payouts depend on policy terms and the insurer’s assessment.',
      exclusions: [
        'Theft without forced/violent entry is excluded.',
        'Stock kept outside the registered shop premises is excluded.',
        'Unverified estimates must be confirmed by the merchant before policy issuance.'
      ]
    };
  }

  let uploadedFile = null;
  let uploadedPhotos = [];

  function captureVideoFrame(videoEl) {
    try {
      const canvas = document.createElement('canvas');
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 360;
      const scale = Math.min(1, 768 / Math.max(vw, vh));
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return '';
    }
  }

  const FRAME_COUNT = 8;

  // Seeks through the video and grabs FRAME_COUNT evenly spaced frames on the
  // device, so the AI sees every shelf instead of a single still.
  function extractVideoFrames(videoEl, onProgress) {
    return new Promise((resolve) => {
      const frames = [];
      const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
      if (!duration) { resolve(frames); return; }
      const times = Array.from({ length: FRAME_COUNT }, (_, i) => Math.min(duration - 0.05, ((i + 0.5) / FRAME_COUNT) * duration));
      let i = 0;
      let watchdog = null;
      const finish = () => { clearTimeout(watchdog); videoEl.removeEventListener('seeked', grab); resolve(frames); };
      const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(finish, 4000); };
      const grab = () => {
        const f = captureVideoFrame(videoEl);
        if (f) frames.push(f);
        onProgress(frames.length);
        i++;
        if (i < times.length) { arm(); videoEl.currentTime = times[i]; } else finish();
      };
      videoEl.addEventListener('seeked', grab);
      arm();
      videoEl.currentTime = times[0];
    });
  }

  function markInventoryDirty() {
    if (!state.record) return;
    state.record.isUserVerified = false;
    const btn = document.getElementById('shopCheckoutBtn');
    if (btn && state.selectedPlan === 'ai') btn.disabled = true;
    const hint = document.getElementById('shopVerifyHint');
    if (hint && state.selectedPlan === 'ai') {
      hint.className = 'alert warn';
      hint.style.margin = '6px 0';
      hint.innerHTML = 'You changed the stock list. Tap <b>Save & Verify Inventory</b> to re-check it before paying.';
    }
  }

  function applyScanResult(res) {
    state.freshRows = true;
    state.record = res.record;
    state.comparison = res.comparison;
    state.disclaimer = res.disclaimer;
    state.notes = res.notes;
    state.salesCheck = res.salesCheck || null;
    state.framesAnalyzed = res.framesAnalyzed || 0;
    if (res.aiStatus) state.aiStatus = res.aiStatus;
  }

  function bindEvents(root, app, chosen) {
    const fileInput = document.getElementById('shopMediaInput');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const picked = Array.from(e.target.files || []);
        if (!picked.length) return;
        state.scanError = '';
        state.photoPreviews.forEach((u) => URL.revokeObjectURL(u));
        state.photoPreviews = [];
        uploadedPhotos = [];
        const video = picked.find((x) => x.type.startsWith('video/'));
        const photos = picked.filter((x) => x.type.startsWith('image/'));
        if (!video && photos.length) {
          if (photos.length > 8) toast('Using the first 8 photos.', 'info');
          const chosenPhotos = photos.slice(0, 8);
          uploadedFile = chosenPhotos[0];
          if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
          state.previewUrl = URL.createObjectURL(chosenPhotos[0]);
          state.previewType = chosenPhotos[0].type;
          state.photoPreviews = chosenPhotos.length > 1 ? chosenPhotos.map((x) => URL.createObjectURL(x)) : [];
          state.capturedFrames = [];
          state.capturedFrameBase64 = '';
          state.framesTarget = 0;
          state.framesReady = false;
          render(root, app);
          uploadedPhotos = await Promise.all(chosenPhotos.map(downscaleImage));
          state.framesReady = true;
          render(root, app);
          return;
        }
        if (video && photos.length) toast('Using the video only. Upload either one video or photos.', 'info');
        const f = video;
        uploadedFile = f;
        if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
        state.previewUrl = URL.createObjectURL(f);
        state.previewType = f.type;
        state.capturedFrameBase64 = '';
        state.capturedFrames = [];
        state.framesTarget = f.type.startsWith('video/') ? FRAME_COUNT : 0;
        state.framesReady = !f.type.startsWith('video/');
        render(root, app);
        if (f.type.startsWith('video/')) {
          // A hidden copy of the video is used for frame grabs so re-renders of
          // the visible preview do not interrupt extraction.
          const vid = document.createElement('video');
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          vid.src = state.previewUrl;
          vid.addEventListener('loadeddata', async () => {
            const frames = await extractVideoFrames(vid, (n) => {
              state.capturedFrames = new Array(n).fill('');
              const b = document.getElementById('shopAnalyzeBtn');
              if (b) b.textContent = `Preparing video frames ${n}/${FRAME_COUNT}…`;
            });
            state.capturedFrames = frames;
            state.capturedFrameBase64 = frames[0] || '';
            state.framesReady = true;
            render(root, app);
          }, { once: true });
          vid.addEventListener('error', () => {
            state.framesReady = true;
            render(root, app);
          }, { once: true });
        }
      });
    }

    document.getElementById('shopSampleBtn')?.addEventListener('click', async () => {
      state.scanning = true;
      render(root, app);
      try {
        const res = await post('/api/shop/analyze-media', { sample: true });
        applyScanResult(res);
        toast('Sample data loaded (not an AI scan).', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        state.scanning = false;
        render(root, app);
      }
    });

    document.getElementById('shopAnalyzeBtn')?.addEventListener('click', async () => {
      if (!uploadedFile) return;
      state.scanning = true;
      render(root, app);
      try {
        state.scanError = '';
        const fd = new FormData();
        if (uploadedPhotos.length) uploadedPhotos.forEach((ph) => fd.append('media', ph));
        else fd.append('media', uploadedFile);
        state.capturedFrames.filter(Boolean).forEach((fr) => fd.append('frames', fr));
        const res = await post('/api/shop/analyze-media', fd);
        applyScanResult(res);
        if (res.record.analysisMode === 'live_ai') {
          toast(`${res.record.aiModel || 'AI'} found ${res.record.items.length} stock lines in ${res.framesAnalyzed || 1} image(s). Please check them.`, 'ok');
        } else if (res.record.analysisMode === 'manual_entry') {
          toast(res.aiError ? 'The AI scan failed. Add items manually or try again.' : 'The AI found no countable stock. Add items manually or try a clearer video.', 'error');
        } else {
          toast('Simulation Mode: sample data shown, not an AI scan.', 'ok');
        }
      } catch (err) {
        // The request itself failed (network, file too large). Say so and let the
        // merchant type the stock in; never show sample stock.
        state.scanError = `${err.message || 'The scan request failed.'} No sample data was used.`;
        toast('The AI scan failed. You can enter stock manually.', 'error');
      } finally {
        state.scanning = false;
        render(root, app);
      }
    });

    document.getElementById('shopManualBtn')?.addEventListener('click', () => startManualEntry(root, app));

    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => app.navigate(b.dataset.go)));

    root.querySelectorAll('[data-ask-lang]').forEach((b) => b.addEventListener('click', () => {
      state.askLang = b.dataset.askLang;
      state.askAnswer = null;
      render(root, app);
    }));
    const ask = async (question) => {
      const q = String(question || '').trim();
      if (!q) return;
      state.askQuestion = q;
      state.askLoading = true;
      render(root, app);
      try {
        state.askAnswer = await post('/api/assistant/chat', { question: q, lang: state.askLang, context: 'shop_cover' });
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        state.askLoading = false;
        render(root, app);
      }
    };
    root.querySelectorAll('[data-ask-chip]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.askChip)));
    document.getElementById('shopAskForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      ask(document.getElementById('shopAskInput')?.value);
    });
    document.getElementById('shopAskSpeak')?.addEventListener('click', () => {
      if (state.askAnswer) window.RakshaI18n.speak(state.askAnswer.answer, state.askLang);
    });

    root.querySelectorAll('[data-select-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPlan = btn.dataset.selectPlan;
        state.planChosen = true;
        render(root, app);
      });
    });

    root.querySelectorAll('input[name="payPlan"]').forEach((r) => r.addEventListener('change', () => {
      state.payPlan = r.value;
      render(root, app);
    }));

    document.getElementById('shopC1')?.addEventListener('change', (e) => {
      state.c1 = e.target.checked;
      render(root, app);
    });
    document.getElementById('shopC2')?.addEventListener('change', (e) => {
      state.c2 = e.target.checked;
      render(root, app);
    });

    const tbody = document.getElementById('shopInvBody');
    if (tbody) {
      tbody.addEventListener('input', (e) => {
        const tr = e.target.closest('tr');
        if (!tr || !state.record) return;
        const idx = Number(tr.dataset.rowIdx);
        const field = e.target.dataset.field;
        if (!field || !state.record.items[idx]) return;
        state.record.items[idx][field] = field === 'qty' || field === 'unitPriceInr'
          ? Math.max(0, Number(e.target.value) || 0)
          : e.target.value;
        const rowTotal = Number(state.record.items[idx].qty) * Number(state.record.items[idx].unitPriceInr);
        state.record.items[idx].totalInr = rowTotal;
        const item = state.record.items[idx];
        if (item.source === 'ai' && field !== undefined) {
          item.source = 'edited';
          const badge = tr.querySelector('[data-source-badge]');
          if (badge) { badge.className = 'badge info'; badge.textContent = 'AI · edited'; }
        }
        markInventoryDirty();
        const cell = tr.querySelector('[data-line-total]');
        if (cell) cell.textContent = inr(rowTotal);
        refreshTotals();
      });

      tbody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-del-item]');
        if (!btn || !state.record) return;
        const idx = Number(btn.dataset.delItem);
        state.record.items.splice(idx, 1);
        state.record.isUserVerified = false;
        render(root, app);
        refreshTotals();
      });
    }

    document.getElementById('shopAddItemBtn')?.addEventListener('click', () => startManualEntry(root, app));

    document.getElementById('shopSaveInvBtn')?.addEventListener('click', async () => {
      if (!state.record) return;
      try {
        if (!state.record.items.length) { toast('Add at least one stock item first.', 'error'); return; }
        if (state.record.items.some((it) => !(Number(it.unitPriceInr) > 0) || !(Number(it.qty) > 0))) {
          toast('Every line needs a quantity and a unit price above zero.', 'error');
          return;
        }
        let res;
        if (!state.record.id) {
          // No scan record yet (AI request failed): create a manual stock list, then verify it.
          const created = await post('/api/shop/inventory', { items: state.record.items, aiError: state.record.aiError || '' });
          res = await put(`/api/shop/inventory/${created.record.id}`, { items: created.record.items, isUserVerified: true });
        } else {
          res = await put(`/api/shop/inventory/${state.record.id}`, {
            items: state.record.items,
            isUserVerified: true
          });
        }
        state.record = res.record;
        state.comparison = res.comparison;
        state.salesCheck = res.salesCheck || state.salesCheck;
        toast('Stock list confirmed. Cover and Paytm sales check updated.', 'ok');
        render(root, app);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('shopCheckoutBtn')?.addEventListener('click', async () => {
      try {
        await post('/api/consent', {
          track: 'shop',
          consentType: 'shop_inventory_and_exclusions',
          exclusionsAcknowledged: state.c1,
          dataSharingAgreed: state.c2,
          language: app.lang
        });
        app.openPaymentModal({
          productId: chosen.productId,
          productTitle: chosen.name,
          amountInr: chosen.annualPremiumInr,
          inventoryId: state.record?.id,
          paymentPlan: state.payPlan,
          metadata: {
            sumInsuredInr: chosen.sumInsuredInr,
            shopName: state.shop?.shopName,
            videoFingerprint: state.record?.videoFingerprint
          },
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
