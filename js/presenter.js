window.RakshaPresenter = (() => {
  const { esc, inr } = window.RakshaApi;
  const { L, familyCopy, speak } = window.RakshaI18n;

  const stock = [
    ['Rice and atta bags', 42, 58800],
    ['Cooking oil tins', 36, 64800],
    ['Biscuits and snacks cartons', 58, 46400],
    ['Soaps and detergent', 120, 38400],
    ['Cold drinks crates', 24, 28800],
    ['Refrigerator and freezer', 2, 95000],
    ['Shelving and counter', 1, 52000]
  ];
  const stockTotal = stock.reduce((a, r) => a + r[2], 0);

  const TX = [
    { id: 'bus', ic: '#0060b0', l: 'Bus', t: 'Bus ticket, Mysuru to Bengaluru', s: 'Tonight 10:30 PM · ₹450', offer: true, why: 'Overnight highway trip: accident risk is real and the cover is relevant. Offer shown once, at checkout, not pre-ticked.' },
    { id: 'groc', ic: '#0a8f5a', l: 'Kir', t: 'Groceries at Ramesh Kirana', s: 'Today · ₹320', offer: false, why: 'Everyday purchase with no new risk. The AI stays silent: no offer, no banner.' },
    { id: 'hosp', ic: '#c2410c', l: 'Hos', t: 'Payment to City Hospital', s: 'Today · ₹2,300', offer: false, why: 'Medical payment. Safeguard rule: never sell to someone at a moment of distress. Silent; a gentle reminder may come weeks later.' },
    { id: 'bike', ic: '#7c3aed', l: 'Fuel', t: 'Fuel, two-wheeler', s: 'Today · ₹200', offer: false, why: 'Routine and frequent. Offering here would be noise, so the AI stays silent.' }
  ];

  const tracks = [
    {
      name: 'Shop',
      title: 'Shop cover from a 30-second video',
      lede: 'A kirana owner on the Paytm merchant app sees their stock is uninsured, films the shop, and gets cover sized to what is actually on the shelves.',
      pilot: { h: 'Pilot: 3,000 merchants, half AI video, half fixed plan', rows: [['Target', 5, '#00baf2', '5% pay'], ['Kill below', 2, '#ffb100', '2%']], p: 'Pass if the AI-video arm converts at least 5% and twice the fixed-plan arm.' },
      steps: [
        { n: 'Merchant home', see: "Their usual dashboard: today's collections and Soundbox status, plus one card saying their stock is not insured.", ai: 'Uses consented payment signals (steady ₹4.6 lakh a month through Paytm) to decide this shop is worth an offer.' },
        { n: 'Film the shop', see: 'A guided camera screen: walk slowly past every shelf for about 30 seconds.', ai: 'Nothing yet. The video stays on the merchant phone until they tap upload.' },
        { n: 'AI scan', see: 'Shelves light up as items are recognised and counted.', ai: 'Detects item types, estimates counts and prices them against wholesale rates (simulation when offline).' },
        { n: 'Cover estimate', see: 'A plain list of what was found and its value, the suggested cover, and price per day.', ai: 'Sizes the sum insured from the video and flags exclusions in plain words before payment.' },
        { n: 'Consent and pay', see: 'Two unticked boxes and one payment button. No pre-ticked add-ons.', ai: 'Records consent with a timestamp for the DPDP log.' },
        { n: 'Policy and proof', see: 'Policy number, a dated stock proof, and a monthly reminder to re-scan.', ai: 'Stores the video fingerprint as proof of stock.' }
      ]
    },
    { name: 'Family', steps: [] },
    {
      name: 'Moment',
      title: 'One-tap cover at the moment of need',
      lede: 'A Paytm user makes everyday payments. The AI offers cover only when the risk is real, and stays silent the rest of the time.',
      pilot: { h: 'Pilot: 50,000 in-app offers', rows: [['Target', 1, '#00baf2', '1% buy'], ['Kill below', 0.3, '#ffb100', '0.3%']], p: 'Pass if at least 1% of shown offers convert.' },
      steps: [
        { n: 'Pick a moment', see: "The user's recent payments. Tap each one to see whether Raksha would speak up.", ai: 'Scores each moment for real risk and relevance, and suppresses offers during medical payments.' },
        { n: 'Checkout offer', see: 'The bus checkout with one optional card: accident cover for this trip for ₹9, not pre-ticked.', ai: 'Prices cover for this trip only and keeps the offer to one line.' },
        { n: 'Covered', see: 'Ticket and cover confirmed together; the policy expires when the trip ends.', ai: 'Learns from response; backs off for 30 days after 3 ignored offers.' }
      ]
    }
  ];

  const state = {
    track: 0,
    step: 0,
    shop: { src: '', plan: 'ai', c1: false, c2: false },
    fam: { chat: [], c1: false, paid: false },
    mo: { tx: null, added: false }
  };

  let timers = [];
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  function qr() {
    let s = '';
    let seed = 7;
    const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let y = 0; y < 21; y++) {
      for (let x = 0; x < 21; x++) {
        const f = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7;
        let on;
        if (f(0, 0) || f(14, 0) || f(0, 14)) {
          const lx = x % 14 >= 7 ? x - 14 : x % 14;
          const ly = y >= 14 ? y - 14 : y;
          on = lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
        } else {
          on = r() > 0.5;
        }
        if (on) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="#0a1a33"/>`;
      }
    }
    return s;
  }

  function shopArt() {
    const cols = ['#f4c430', '#e63946', '#2a9d8f', '#f1faee', '#457b9d', '#ffb703', '#8ecae6'];
    let h = '';
    [16, 84, 152].forEach((top, k) => {
      h += `<div class="shelf" style="top:${top + 48}px"></div><div class="goods" style="top:${top + 6}px;height:40px">`
        + Array.from({ length: 7 }, (_, i) => `<span style="background:${cols[(i + k * 2) % 7]}"></span>`).join('')
        + '</div>';
    });
    return h;
  }

  function render(root, appState) {
    clearTimers();
    const lang = appState.lang || 'en';
    const T = state.track;
    const st = state.step;
    const copy = T === 1 ? familyCopy[lang] : null;
    const t = tracks[T];
    const steps = copy ? copy.steps : t.steps;
    const s = steps[Math.min(st, steps.length - 1)];
    const pilot = copy ? copy.pilot : t.pilot;

    let aiNote = s.ai;
    if (T === 2 && st === 0 && state.mo.tx) {
      const tx = TX.find((v) => v.id === state.mo.tx);
      if (tx) aiNote = (tx.offer ? 'Offer: ' : 'Silent: ') + tx.why;
    }

    const max = T === 1 ? 12 : T === 2 ? 10 : 6;
    const sc = T === 2 ? 10 : 1;
    const rows = copy
      ? [[pilot.target, 10, '#00baf2', pilot.targetValue], [pilot.kill, 3, '#ffb100', pilot.killValue]]
      : pilot.rows;

    const bar = (title, sub) => `<div class="sb"><span>4:59</span><span>4G ▮▮▮</span></div><div class="ab"><small>${esc(sub)}</small><strong>${esc(title)}</strong></div>`;
    let scrHtml = '';

    if (T === 0) {
      const sh = state.shop;
      if (st === 0) {
        scrHtml = bar('Ramesh Kirana Stores', 'Paytm for Business') + `<div class="body">
          <div class="c"><p>Today's collection</p><div style="font-size:26px;font-weight:800">${inr(18420)}</div><p>142 payments · Soundbox online</p></div>
          <div class="c hero"><h4>Your shop stock is not insured</h4><p>About ${inr(3800)} worth of stock is sold every hour. Cover starts at about ₹4 a day.</p><button class="pb" data-p-go="1">Check my cover</button></div>
          <div class="c"><h4>Settlements</h4><p>${inr(16950)} settled to bank at 9:00 PM</p></div></div>`;
      } else if (st === 1) {
        scrHtml = bar('Film your shop', 'Raksha · Step 1 of 3') + `<div class="body">
          <div class="cam">${shopArt()}</div>
          <div class="c" style="margin-top:10px"><h4>Walk slowly past every shelf</h4><p>About 30 seconds. Nothing uploads until you tap.</p>
          <button class="pb" data-p-sample="1">Use sample shop video</button>
          ${sh.src ? `<div class="alert ok">Selected: ${esc(sh.src)}</div>` : ''}</div></div>`;
      } else if (st === 2) {
        scrHtml = bar('Scanning your shop', 'Raksha · Step 2 of 3') + `<div class="body">
          <div class="cam" id="pCam">${shopArt()}<div class="scan-beam"></div></div>
          <div class="progress-track" style="margin:10px 0"><div class="progress-fill" id="pPg" style="width:0%"></div></div>
          <div class="c"><h4 id="pSct">Looking at shelves…</h4><div id="pFound"></div></div></div>`;
      } else if (st === 3) {
        const ai = sh.plan === 'ai';
        const sum = ai ? 400000 : 200000;
        const prem = ai ? 1480 : 999;
        scrHtml = bar('Your cover estimate', 'Raksha · Step 3 of 3') + `<div class="body">
          <div class="c"><p>Stock and fittings found</p><div style="font-size:24px;font-weight:800">${inr(stockTotal)}</div>
          ${stock.map((r) => `<div class="row-kv"><span>${esc(r[0])} <small class="mute">× ${r[1]}</small></span><b>${inr(r[2])}</b></div>`).join('')}
          <div class="alert ok">Matches Paytm sales: ${inr(460000)}/mo</div></div>
          <div class="seg"><button data-p-plan="ai" aria-pressed="${ai}">Sized for you</button><button data-p-plan="fixed" aria-pressed="${!ai}">Fixed plan</button></div>
          <div class="c" style="margin-top:8px"><div class="row-kv"><span>Sum insured</span><b>${inr(sum)}</b></div><div class="row-kv"><span>Premium</span><b>${inr(prem)}/yr</b></div>
          <div class="alert warn">Not covered: theft without forced entry and stock outside shop.</div>
          <button class="pb" data-p-go="4">Continue</button></div></div>`;
      } else if (st === 4) {
        const p = sh.plan === 'ai' ? 1480 : 999;
        scrHtml = bar('Confirm and pay', 'Raksha') + `<div class="body">
          <div class="c"><h4>Before you pay</h4>
          <label class="check-row"><input type="checkbox" data-p-ck="c1" ${sh.c1 ? 'checked' : ''}>I have read the exclusions.</label>
          <label class="check-row"><input type="checkbox" data-p-ck="c2" ${sh.c2 ? 'checked' : ''}>I agree to share shop video & payment summary.</label></div>
          <div class="c"><div class="row-kv"><span>Total</span><b>${inr(p)}</b></div>
          <button class="pb" data-p-go="5" ${sh.c1 && sh.c2 ? '' : 'disabled'}>Pay ${inr(p)} (Demo)</button></div></div>`;
      } else {
        scrHtml = bar('You are covered', 'Raksha') + `<div class="body">
          <div class="c hero"><p>Policy RK-SH-2612-0481</p><div style="font-size:26px;font-weight:800">${inr(sh.plan === 'ai' ? 400000 : 200000)}</div><p>Fire, burglary & flood · valid to Dec 2027</p></div>
          <div class="c"><h4>Stock proof saved</h4><div class="row-kv"><span>Items counted</span><b>283</b></div><div class="row-kv"><span>Fingerprint</span><b>a91f…7c2e</b></div></div></div>`;
      }
    } else if (T === 1) {
      const lg = L[lang];
      const p = copy.phone;
      if (st === 0) {
        scrHtml = bar('Ramesh Kirana Stores', 'Paytm for Business') + `<div class="body">
          <div class="alert ok" style="margin-top:0;margin-bottom:10px">${esc(p.cert)}</div>
          <div class="c"><h4>${esc(p.newCover)}</h4><p>${esc(p.customer)}</p>
          <p style="margin:8px 0 4px;font-size:12.5px">${esc(p.language)}</p>
          <div class="seg" style="margin-bottom:8px">${Object.keys(L).map((k) => `<button type="button" data-p-lang="${k}" aria-pressed="${k === lang}">${esc(L[k].n)}</button>`).join('')}</div>
          <button class="pb" data-p-go="1">${esc(p.start)}</button></div></div>`;
      } else if (st === 1) {
        scrHtml = bar(p.choose, p.forFamily) + `<div class="body">
          ${p.products.map((x) => `<div class="c"><h4>${esc(x[0])}</h4><p>${esc(x[1])}</p><div class="row-kv"><span>${esc(p.perYear)}</span><b>${esc(x[2])}</b></div></div>`).join('')}
          <div class="c hero"><h4>${esc(p.bundle)}</h4><p>${esc(p.bundlePrice)}</p><button class="pb" data-p-go="2">${esc(p.ask)}</button></div></div>`;
      } else if (st === 2) {
        scrHtml = bar(p.askRaksha, `${p.voice} · ${lg.n}`) + `<div class="body">
          <div class="chat-box" style="max-height:210px"><div class="chat-bubble bot">${esc(lg.hi)}</div>
          ${state.fam.chat.map((m) => `<div class="chat-bubble ${m.me ? 'user' : 'bot'}">${esc(m.t)}${m.f ? `<div class="alert warn">${esc(p.waitingFlag)}</div>` : ''}</div>`).join('')}</div>
          <div class="chip-row">${lg.q.map((q, i) => `<button class="chip" data-p-q="${i}">${esc(q)}</button>`).join('')}</div>
          <button class="mic" data-p-mic="1" aria-label="${esc(p.voice)}">🎙️</button>
          <button class="pb" data-p-go="3">${esc(p.ready)}</button></div>`;
      } else if (st === 3) {
        scrHtml = bar(p.confirm, p.bundleShort) + `<div class="body">
          <div class="c"><h4>${esc(p.read)}</h4><p>${esc(p.waiting)}</p>
          <label class="check-row"><input type="checkbox" data-p-ck="fc" ${state.fam.c1 ? 'checked' : ''}>${esc(p.understood)}</label></div>
          <div class="c" style="text-align:center"><p>${esc(p.scan)}</p>
          <svg viewBox="0 0 21 21" width="130" height="130" style="margin:8px auto;display:block">${qr()}</svg>
          <button class="pb" data-p-fpay="1" ${state.fam.c1 ? '' : 'disabled'}>${esc(state.fam.paid ? p.paid : p.simulate)}</button></div>
          ${state.fam.paid ? `<div class="alert ok">${esc(p.policy)}</div>` : ''}</div>`;
      } else {
        scrHtml = bar(p.claim, p.forFamily) + `<div class="body">
          <div class="c"><h4>${esc(p.hospital)}</h4><p>${esc(p.summary)}</p>
          <div class="stepper"><span class="step-pill done">${esc(p.reported)}</span><span class="step-pill done">${esc(p.papers)}</span><span class="step-pill active">${esc(p.review)}</span><span class="step-pill">${esc(p.paidStatus)}</span></div></div>
          <div class="c"><h4>${esc(p.papers)}</h4><div class="row-kv"><span>${esc(p.discharge)}</span><b style="color:var(--ok)">${esc(p.checked)}</b></div>
          <div class="row-kv"><span>${esc(p.bill)}</span><b style="color:var(--ok)">${esc(p.checked)}</b></div>
          <div class="alert ok">${esc(p.payout)} ${inr(3000)} ${esc(p.payoutDetails)}</div></div></div>`;
      }
    } else {
      const m = state.mo;
      if (st === 0) {
        const x = TX.find((v) => v.id === m.tx);
        scrHtml = bar('Payment history', 'Paytm') + `<div class="body">
          ${TX.map((tx) => `<button class="tx" data-p-tx="${tx.id}" aria-pressed="${tx.id === m.tx}"><span class="ic" style="background:${tx.ic}">${tx.l}</span><div><b>${esc(tx.t)}</b><br><small class="mute">${esc(tx.s)}</small></div></button>`).join('')}
          ${x ? (x.offer ? `<div class="c hero"><h4>Raksha offers cover here</h4><p>${esc(x.why)}</p><button class="pb" data-p-go="1">See checkout</button></div>` : `<div class="c"><h4>Raksha stays silent</h4><p>${esc(x.why)}</p></div>`) : ''}</div>`;
      } else if (st === 1) {
        scrHtml = bar('Bus checkout', 'Mysuru → Bengaluru · 10:30 PM') + `<div class="body">
          <div class="c"><div class="row-kv"><span>Seat 14A, sleeper</span><b>${inr(450)}</b></div><div class="row-kv"><span>Accident cover</span><b>${m.added ? '₹9' : '—'}</b></div><div class="row-kv"><span>Total</span><b>${inr(450 + (m.added ? 9 : 0))}</b></div></div>
          <div class="c" style="border:2px solid ${m.added ? 'var(--ok)' : 'var(--cyan)'}"><h4>Accident cover for this trip</h4><p>₹2 lakh tonight. Never pre-ticked.</p>
          <label class="check-row"><input type="checkbox" data-p-ck="add" ${m.added ? 'checked' : ''}>Add for ₹9</label></div>
          <button class="pb" data-p-go="2">Pay ${inr(450 + (m.added ? 9 : 0))}</button></div>`;
      } else {
        scrHtml = bar('Booking confirmed', 'Paytm Travel') + `<div class="body">
          <div class="c hero"><p>Seat 14A · 10:30 PM</p><div style="font-size:22px;font-weight:800">Mysuru → Bengaluru</div></div>
          ${m.added ? '<div class="c"><h4>You are covered tonight</h4><div class="row-kv"><span>Accident cover</span><b>₹2,00,000</b></div><p>Policy RK-MO-2612-90231</p></div>' : '<div class="c"><h4>No cover added</h4><p>Raksha will not ask again on this trip.</p></div>'}</div>`;
      }
    }

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h1>Presenter Walkthrough & Phone Simulator</h1>
          <p>Original 3-track interactive walkthrough preserved and synced with EN / HI / KN localization.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn ${T === 0 ? 'btn-navy' : 'btn-secondary'}" data-p-track="0">1. Shop</button>
          <button type="button" class="btn ${T === 1 ? 'btn-navy' : 'btn-secondary'}" data-p-track="1">2. Family</button>
          <button type="button" class="btn ${T === 2 ? 'btn-navy' : 'btn-secondary'}" data-p-track="2">3. Moment</button>
        </div>
      </div>

      <div class="presenter-layout">
        <section>
          <div class="card">
            <h2 style="margin-top:0">${esc(copy ? copy.title : t.title)}</h2>
            <p class="mute">${esc(copy ? copy.lede : t.lede)}</p>
            <div class="chip-row" style="margin:14px 0 18px">
              ${steps.map((x, i) => `<button type="button" class="btn btn-sm ${i === st ? 'btn-primary' : 'btn-secondary'}" data-p-go="${i}">${i + 1}. ${esc(x.n)}</button>`).join('')}
            </div>

            <div class="grid grid-2">
              <div class="card" style="background:var(--surface-soft)">
                <div class="kpi-label">${esc(copy ? copy.notes.see : 'What the customer sees')}</div>
                <p style="margin:8px 0 0">${esc(s.see)}</p>
              </div>
              <div class="card" style="background:#f0fbff;border-color:#98e3fc">
                <div class="kpi-label">${esc(copy ? copy.notes.ai : 'What the AI does')}</div>
                <p style="margin:8px 0 0">${esc(aiNote)}</p>
              </div>
            </div>

            <div class="card hero" style="margin-top:16px">
              <h3 style="margin:0 0 10px">${esc(pilot.h)}</h3>
              ${rows.map((r) => `
                <div style="display:grid;grid-template-columns:8em 1fr 5em;gap:10px;align-items:center;font-size:13px;margin:7px 0">
                  <span>${esc(r[0])}</span>
                  <div class="progress-track" style="background:rgba(255,255,255,0.2)"><div class="progress-fill" style="width:${Math.min(100, (r[1] * sc) / max * 100)}%;background:${r[2]}"></div></div>
                  <span style="text-align:right;font-weight:700">${esc(r[3])}</span>
                </div>
              `).join('')}
              <p style="margin:10px 0 0;font-size:13px">${esc(pilot.p)}</p>
            </div>

            <div style="display:flex;gap:10px;margin-top:16px">
              <button type="button" class="btn btn-secondary" style="flex:1" data-p-prev="1" ${st === 0 ? 'disabled' : ''}>${esc(copy ? copy.nav.back : 'Back')}</button>
              <button type="button" class="btn btn-acc" style="flex:1" data-p-next="1">${esc(st === steps.length - 1 ? (T < 2 ? (copy ? copy.nav.nextTrack : 'Next track') : (copy ? copy.nav.restart : 'Start over')) : (copy ? copy.nav.next : 'Next step'))}</button>
            </div>
            <p class="mute" style="margin-top:12px;font-size:12.5px">${esc(copy ? copy.disclaimer : 'Concept demo mode. Switch off Presenter Mode anytime to use the full platform workspace.')}</p>
          </div>
        </section>

        <div class="phone-col">
          <div class="phone"><div class="scr">${scrHtml}</div></div>
        </div>
      </div>
    `;

    if (T === 0 && st === 2) {
      let i = 0;
      const pos = [[20, 26], [60, 100], [40, 175], [200, 36], [150, 115], [240, 180], [100, 52]];
      const tick = () => {
        const pg = document.getElementById('pPg');
        const found = document.getElementById('pFound');
        const cam = document.getElementById('pCam');
        const sct = document.getElementById('pSct');
        if (!pg || !found || !cam) return;
        if (i < stock.length) {
          const r = stock[i];
          found.insertAdjacentHTML('beforeend', `<div class="row-kv"><span>${esc(r[0])}</span><b>× ${r[1]}</b></div>`);
          cam.insertAdjacentHTML('beforeend', `<span class="tag" style="left:${pos[i][0] * 0.33 + 5}%;top:${pos[i][1]}px">${esc(r[0].split(' ')[0])} ×${r[1]}</span>`);
          i++;
          pg.style.width = `${(i / stock.length) * 100}%`;
          timers.push(setTimeout(tick, 450));
        } else if (sct) {
          sct.textContent = 'Done. 283 items found';
          timers.push(setTimeout(() => {
            state.step = 3;
            render(root, appState);
          }, 800));
        }
      };
      timers.push(setTimeout(tick, 400));
    }

    root.onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.pTrack != null) {
        state.track = Number(btn.dataset.pTrack);
        state.step = 0;
        render(root, appState);
      } else if (btn.dataset.pGo != null) {
        state.step = Number(btn.dataset.pGo);
        render(root, appState);
      } else if (btn.dataset.pPlan) {
        state.shop.plan = btn.dataset.pPlan;
        render(root, appState);
      } else if (btn.dataset.pLang) {
        state.fam.chat = [];
        appState.setLanguage(btn.dataset.pLang);
      } else if (btn.dataset.pSample) {
        state.shop.src = 'sample-shop-walkthrough.mp4 (sample)';
        state.step = 2;
        render(root, appState);
      } else if (btn.dataset.pQ != null) {
        const qIdx = Number(btn.dataset.pQ);
        const lg = L[lang];
        state.fam.chat.push({ me: 1, t: lg.q[qIdx] });
        state.fam.chat.push({ t: lg.a[qIdx], f: lg.flag[qIdx] });
        speak(lg.a[qIdx], lang);
        render(root, appState);
      } else if (btn.dataset.pMic) {
        const lg = L[lang];
        const qIdx = Math.floor(state.fam.chat.length / 2) % 3;
        state.fam.chat.push({ me: 1, t: lg.q[qIdx] });
        state.fam.chat.push({ t: lg.a[qIdx], f: lg.flag[qIdx] });
        speak(lg.a[qIdx], lang);
        render(root, appState);
      } else if (btn.dataset.pFpay) {
        state.fam.paid = true;
        render(root, appState);
      } else if (btn.dataset.pTx) {
        state.mo.tx = btn.dataset.pTx;
        render(root, appState);
      } else if (btn.dataset.pPrev && state.step > 0) {
        state.step--;
        render(root, appState);
      } else if (btn.dataset.pNext) {
        if (state.step < steps.length - 1) state.step++;
        else if (state.track < 2) { state.track++; state.step = 0; }
        else { state.track = 0; state.step = 0; }
        render(root, appState);
      }
    };

    root.onchange = (e) => {
      const ck = e.target.dataset.pCk;
      if (!ck) return;
      if (ck === 'c1') state.shop.c1 = e.target.checked;
      if (ck === 'c2') state.shop.c2 = e.target.checked;
      if (ck === 'fc') state.fam.c1 = e.target.checked;
      if (ck === 'add') state.mo.added = e.target.checked;
      render(root, appState);
    };
  }

  return { render };
})();
