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
    scanning: false,
    selectedPlan: 'ai',
    c1: false,
    c2: false,
    issuedPolicy: null
  };

  async function render(root, app) {
    if (!state.shop) {
      root.innerHTML = '<div class="card">Loading AI Shop Insurance…</div>';
      try {
        const data = await get('/api/shop/overview');
        state.shop = data.shop;
        state.record = data.latestInventory;
        state.comparison = computeComparison(state.record?.totalValuationInr || 384200);
      } catch (err) {
        root.innerHTML = `<div class="alert danger">${esc(err.message)}</div>`;
        return;
      }
    }

    const { t } = window.RakshaI18n;
    const lang = app.lang || 'en';
    const rec = state.record;
    const cmp = state.comparison;
    const items = rec?.items || [];
    const totalVal = items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unitPriceInr || 0), 0);
    const chosen = state.selectedPlan === 'ai' ? cmp.aiSized : cmp.fixedPlan;

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h1>${esc(t(lang, 'shopTitle'))}</h1>
          <p>${esc(t(lang, 'shopSub'))}</p>
        </div>
        <span class="badge ${rec?.analysisMode === 'live_ai' ? 'ok' : 'warn'}">
          ${rec?.analysisMode === 'live_ai' ? 'Live Vision AI' : 'Simulation Mode (Editable)'}
        </span>
      </div>

      <div class="grid grid-asymmetric" style="margin-bottom:18px">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div>
              <h3 style="margin:0">${esc(state.shop.shopName)}</h3>
              <div class="mute">${esc(state.shop.category)} · ${esc(state.shop.city)} · Monthly Paytm Volume: ${inr(state.shop.monthlyVolumeInr)}</div>
            </div>
            <span class="badge ${rec?.isUserVerified ? 'ok' : 'warn'}">
              ${rec?.isUserVerified ? 'Merchant Verified Stock' : 'Unverified Estimate — Review Needed'}
            </span>
          </div>

          <div class="media-stage" id="shopMediaStage">
            ${state.previewUrl
              ? (state.previewType.startsWith('video/')
                ? `<video id="shopVideoPreview" src="${esc(state.previewUrl)}" controls muted playsinline></video>`
                : `<img src="${esc(state.previewUrl)}" alt="Uploaded shop preview">`)
              : `<div style="text-align:center;color:#cfe9ff;padding:28px">
                  <div style="font-size:28px;margin-bottom:6px">🏪</div>
                  <strong>Upload a shop photo or 30s walkthrough video</strong>
                  <div style="font-size:12.5px;opacity:0.85;margin-top:4px">Supports JPG, PNG, WEBP, MP4, WebM up to 25 MB. Video frames are extracted locally for AI inspection.</div>
                </div>`}
            ${state.scanning ? '<div class="scan-beam"></div>' : ''}
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
            <label class="btn btn-primary" style="cursor:pointer">
              ${esc(t(lang, 'uploadMediaBtn'))}
              <input type="file" id="shopMediaInput" accept="image/*,video/*" hidden>
            </label>
            <button type="button" class="btn btn-secondary" id="shopSampleBtn">${esc(t(lang, 'sampleScanBtn'))}</button>
            <button type="button" class="btn btn-navy" id="shopAnalyzeBtn" ${state.previewUrl ? '' : 'disabled'}>
              ${state.scanning ? 'Analyzing Media…' : esc(t(lang, 'analyzeMediaBtn'))}
            </button>
          </div>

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

          <div class="card" style="background:var(--surface-soft);padding:14px;margin-bottom:10px">
            <div class="kpi-label">${esc(chosen.name)}</div>
            <div class="kpi-value">${inr(chosen.sumInsuredInr)}</div>
            <div class="row-kv"><span>Estimated Annual Premium</span><b>${inr(chosen.annualPremiumInr)}/yr</b></div>
            <div class="row-kv"><span>Daily Equivalent</span><b>₹${chosen.dailyCostInr}/day</b></div>
            <div class="row-kv"><span>Total Stock Valuation</span><b>${inr(totalVal)}</b></div>
            <div class="row-kv"><span>Stock Fingerprint</span><code>${esc(rec?.videoFingerprint || 'pending')}</code></div>
          </div>

          ${state.selectedPlan === 'fixed' && cmp.fixedPlan.underinsuredGapInr > 0
            ? `<div class="alert warn"><strong>Under-insurance Warning:</strong> Your stock valuation exceeds ₹2,00,000 by <strong>${inr(cmp.fixedPlan.underinsuredGapInr)}</strong>. A major loss would be only partially covered.</div>`
            : `<div class="alert ok">AI-sized sum insured aligns closely with your verified inventory valuation and monthly Paytm sales.</div>`}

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
            <button type="button" class="btn btn-acc" style="width:100%;margin-top:6px" id="shopCheckoutBtn" ${state.c1 && state.c2 ? '' : 'disabled'}>
              Proceed to Payment (${inr(chosen.annualPremiumInr)})
            </button>
          </div>

          ${state.issuedPolicy ? `
            <div class="alert ok" style="margin-top:12px">
              <strong>Policy Issued After Verification ✓</strong><br>
              Policy: <b>${esc(state.issuedPolicy.policyNumber)}</b> · Cover: <b>${inr(state.issuedPolicy.coverageAmountInr)}</b><br>
              Ref: <code>${esc(state.issuedPolicy.partnerVerificationRef)}</code>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <h3 style="margin:0">${esc(t(lang, 'invTableTitle'))}</h3>
            <div class="mute">Edit quantities or prices to correct AI detections. Total Stock Valuation updates live.</div>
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
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="shopInvBody">
              ${items.map((it, idx) => `
                <tr data-row-idx="${idx}">
                  <td><input class="input-sm" data-field="name" value="${esc(it.name)}"></td>
                  <td><input class="input-sm" data-field="category" value="${esc(it.category)}"></td>
                  <td><input class="input-sm" style="width:78px" type="number" min="0" data-field="qty" value="${Number(it.qty)}"></td>
                  <td><input class="input-sm" style="width:100px" type="number" min="0" data-field="unitPriceInr" value="${Number(it.unitPriceInr)}"></td>
                  <td><strong data-line-total>${inr(Number(it.qty) * Number(it.unitPriceInr))}</strong></td>
                  <td><span class="badge ${it.confidence >= 0.85 ? 'ok' : 'warn'}">${Math.round((it.confidence || 0.8) * 100)}%</span></td>
                  <td><button type="button" class="btn btn-danger btn-sm" data-del-item="${idx}">Remove</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindEvents(root, app, chosen);
  }

  function computeComparison(totalValuationInr) {
    const roundedSum = Math.max(100000, Math.ceil(totalValuationInr / 50000) * 50000);
    const aiPremium = Math.max(999, Math.round(roundedSum * 0.0037));
    const fixedSum = 200000;
    const fixedPremium = 999;
    return {
      aiSized: {
        productId: 'prod_shop_ai',
        name: 'Raksha Dukandar AI-Sized Cover',
        sumInsuredInr: roundedSum,
        annualPremiumInr: aiPremium,
        dailyCostInr: Number((aiPremium / 365).toFixed(1))
      },
      fixedPlan: {
        productId: 'prod_shop_fixed',
        name: 'Raksha Dukandar Fixed Starter Plan',
        sumInsuredInr: fixedSum,
        annualPremiumInr: fixedPremium,
        dailyCostInr: Number((fixedPremium / 365).toFixed(1)),
        underinsuredGapInr: Math.max(0, totalValuationInr - fixedSum)
      },
      exclusions: [
        'Theft without forced/violent entry is excluded.',
        'Stock kept outside the registered shop premises is excluded.',
        'Unverified estimates must be confirmed by the merchant before policy issuance.'
      ]
    };
  }

  let uploadedFile = null;

  function captureVideoFrame(videoEl) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(640, videoEl.videoWidth || 640);
      canvas.height = Math.min(360, videoEl.videoHeight || 360);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.78);
    } catch {
      return '';
    }
  }

  function bindEvents(root, app, chosen) {
    const fileInput = document.getElementById('shopMediaInput');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        uploadedFile = f;
        if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
        state.previewUrl = URL.createObjectURL(f);
        state.previewType = f.type;
        state.capturedFrameBase64 = '';
        render(root, app);
        if (f.type.startsWith('video/')) {
          setTimeout(() => {
            const vid = document.getElementById('shopVideoPreview');
            if (vid) {
              vid.addEventListener('loadeddata', () => {
                vid.currentTime = Math.min(1, vid.duration / 2 || 0.2);
              }, { once: true });
              vid.addEventListener('seeked', () => {
                state.capturedFrameBase64 = captureVideoFrame(vid);
              }, { once: true });
            }
          }, 60);
        }
      });
    }

    document.getElementById('shopSampleBtn')?.addEventListener('click', async () => {
      state.scanning = true;
      render(root, app);
      try {
        const res = await post('/api/shop/analyze-media', { sample: true });
        state.record = res.record;
        state.comparison = res.comparison;
        state.disclaimer = res.disclaimer;
        state.notes = res.notes;
        toast('Sample shop stock scan complete. Review quantities below.', 'ok');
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
        const fd = new FormData();
        fd.append('media', uploadedFile);
        if (state.capturedFrameBase64) fd.append('previewFrameBase64', state.capturedFrameBase64);
        const res = await post('/api/shop/analyze-media', fd);
        state.record = res.record;
        state.comparison = res.comparison;
        state.disclaimer = res.disclaimer;
        state.notes = res.notes;
        toast(`Media analyzed (${res.record.analysisMode}). Please verify estimates.`, 'ok');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        state.scanning = false;
        render(root, app);
      }
    });

    root.querySelectorAll('[data-select-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPlan = btn.dataset.selectPlan;
        render(root, app);
      });
    });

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
        const cell = tr.querySelector('[data-line-total]');
        if (cell) cell.textContent = inr(rowTotal);
        const grand = state.record.items.reduce((s, r) => s + Number(r.qty) * Number(r.unitPriceInr), 0);
        const totalEl = document.getElementById('shopTotalVal');
        if (totalEl) totalEl.textContent = inr(grand);
      });

      tbody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-del-item]');
        if (!btn || !state.record) return;
        const idx = Number(btn.dataset.delItem);
        state.record.items.splice(idx, 1);
        render(root, app);
      });
    }

    document.getElementById('shopAddItemBtn')?.addEventListener('click', () => {
      if (!state.record) return;
      state.record.items.push({
        id: `itm_manual_${Date.now()}`,
        name: 'New Stock Item',
        category: 'Other',
        qty: 1,
        unitPriceInr: 500,
        totalInr: 500,
        confidence: 1
      });
      render(root, app);
    });

    document.getElementById('shopSaveInvBtn')?.addEventListener('click', async () => {
      if (!state.record) return;
      try {
        const res = await put(`/api/shop/inventory/${state.record.id}`, {
          items: state.record.items,
          isUserVerified: true
        });
        state.record = res.record;
        state.comparison = res.comparison;
        toast('Inventory verified & saved. Cover recalculated.', 'ok');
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
