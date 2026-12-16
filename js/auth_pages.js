window.RakshaAuthPages = (() => {
  const { post, esc, toast, setToken } = window.RakshaApi;

  const COPY = {
    en: {
      badge: 'Paytm Raksha · UPI & Protection Ecosystem',
      heroTitle: 'Simple protection built right into everyday payments',
      heroSub: 'Scan shop stock with AI, explain family health cover in English, हिन्दी, or ಕನ್ನಡ, and get ethical one-tap trip cover—never auto-added to your UPI bill.',
      signInCta: 'Login to Paytm Raksha',
      registerCta: 'Create New Account',
      tracksTitle: 'Everything in One Payment & Insurance App',
      t1Title: 'Shop Stock AI',
      t1Desc: '30-sec shop scan with editable inventory and fire/burglary cover sized to real stock.',
      t2Title: 'Family Counter AI',
      t2Desc: 'Voice & PDF policy assistant in EN/HI/KN with clear waiting-period & exclusion flags.',
      t3Title: 'Smart Checkout Cover',
      t3Desc: 'Context-aware ₹9 transit cover at checkout; strictly silent during hospital payments.',
      extraTitle: 'Trusted Fintech Architecture',
      e1: 'Insurance Wallet with renewal alerts & downloadable policy summaries',
      e2: 'AI Claim Assistant with PDF extraction & missing document checks',
      e3: 'Razorpay Test Mode / Simulation checkout & DPDP consent audit logs',
      backLanding: '← Back to Welcome',
      loginHeading: 'Login to Paytm Raksha',
      loginSub: 'Enter your +91 mobile number or email to open your UPI & Insurance home.',
      tabSignIn: 'Login',
      tabRegister: 'Create Account',
      demoTitle: 'Quick Saved Accounts (1-Tap Demo Login)',
      demoSub: 'Manual password for demo accounts: RakshaDemo@2026'
    },
    hi: {
      badge: 'Paytm Raksha · UPI और बीमा मंच',
      heroTitle: 'रोज़मर्रा के भुगतान के साथ आसान और भरोसेमंद सुरक्षा',
      heroSub: 'AI से दुकान का स्टॉक स्कैन करें, अंग्रेज़ी/हिन्दी/कನ್ನಡ में परिवार कवर समझें, और चेकआउट पर नैतिक सुरक्षा पाएं।',
      signInCta: 'Paytm Raksha में लॉगिन करें',
      registerCta: 'नया खाता बनाएँ',
      tracksTitle: 'एक ही पेमेंट और बीमा ऐप में सब कुछ',
      t1Title: 'दुकान स्टॉक AI',
      t1Desc: 'वीडियो/फ़ोटो से दुकान के स्टॉक का अनुमान और सही कवर।',
      t2Title: 'परिवार AI सहायक',
      t2Desc: 'EN/HI/KN में आवाज़ और पॉलिसी PDF विश्लेषण।',
      t3Title: 'स्मार्ट चेकआउट कवर',
      t3Desc: 'यात्रा पर ₹9 कवर; अस्पताल भुगतान के समय बिल्कुल शांत।',
      extraTitle: 'विश्वसनीय फिनटेक सुरक्षा',
      e1: 'बीमा वॉलेट, नवीनीकरण अलर्ट और पॉलिसी सारांश डाउनलोड',
      e2: 'दस्तावेज़ पहचान और छूटे कागज़ात बताने वाला AI क्लेम',
      e3: 'Razorpay टेस्ट / सिमुलेशन भुगतान और DPDP सहमति लॉग',
      backLanding: '← स्वागत पेज पर लौटें',
      loginHeading: 'Paytm Raksha लॉगिन',
      loginSub: 'अपना +91 मोबाइल नंबर या ईमेल दर्ज करें।',
      tabSignIn: 'लॉगिन',
      tabRegister: 'नया खाता',
      demoTitle: 'त्वरित सेव्ड अकाउंट (एक टैप लॉगिन)',
      demoSub: 'डेमो पासवर्ड: RakshaDemo@2026'
    },
    kn: {
      badge: 'Paytm Raksha · UPI ಮತ್ತು ವಿಮಾ ವೇದಿಕೆ',
      heroTitle: 'ದೈನಂದಿನ ಪಾವತಿಗಳೊಂದಿಗೆ ಸರಳ ಮತ್ತು ನಂಬಿಕೆಯ ರಕ್ಷಣೆ',
      heroSub: 'AI ಮೂಲಕ ಅಂಗಡಿ ದಾಸ್ತಾನು ಸ್ಕ್ಯಾನ್, EN/HI/KN ಭಾಷೆಗಳಲ್ಲಿ ಕುಟುಂಬ ವಿಮೆ ಸಹಾಯ, ಮತ್ತು ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ನೈತಿಕ ವಿಮಾ ಆಯ್ಕೆ.',
      signInCta: 'Paytm Raksha ಗೆ ಲಾಗಿನ್ ಆಗಿ',
      registerCta: 'ಹೊಸ ಖಾತೆ ತೆರೆಯಿರಿ',
      tracksTitle: 'ಒಂದೇ ಪೇಮೆಂಟ್ ಮತ್ತು ವಿಮಾ ಆ್ಯಪ್‌ನಲ್ಲಿ ಎಲ್ಲವೂ',
      t1Title: 'ಅಂಗಡಿ ಸ್ಟಾಕ್ AI',
      t1Desc: 'ವೀಡಿಯೊ/ಫೋಟೋ ಮೂಲಕ ಅಂಗಡಿ ದಾಸ್ತಾನು ಮೌಲ್ಯಮಾಪನ ಮತ್ತು ಕವರ್.',
      t2Title: 'ಕುಟುಂಬ AI ಸಹಾಯಕ',
      t2Desc: 'EN/HI/KN ಧ್ವನಿ ಸಹಾಯ ಮತ್ತು ಪಾಲಿಸಿ PDF ವಿಶ್ಲೇಷಣೆ.',
      t3Title: 'ಸ್ಮಾರ್ಟ್ ಚೆಕ್‌ಔಟ್ ಕವರ್',
      t3Desc: 'ಪ್ರಯಾಣಕ್ಕೆ ₹9 ರಕ್ಷಣೆ; ಆಸ್ಪತ್ರೆ ಪಾವತಿಯಲ್ಲಿ ಯಾವುದೇ ಮಾರಾಟವಿಲ್ಲ.',
      extraTitle: 'ನಂಬಿಕೆಯ ಫಿನ್‌ಟೆಕ್ ವಾಸ್ತುಶಿಲ್ಪ',
      e1: 'ನವೀಕರಣ ಜ್ಞಾಪನೆ ಮತ್ತು ಡೌನ್‌ಲೋಡ್ ಸಾರಾಂಶದೊಂದಿಗೆ ವಿಮಾ ವಾಲೆಟ್',
      e2: 'ದಾಖಲೆ ಪರಿಶೀಲನೆ ಮತ್ತು ಬಾಕಿ ಕಾಗದಪತ್ರ ತೋರಿಸುವ AI ಕ್ಲೇಮ್',
      e3: 'Razorpay ಟೆಸ್ಟ್ / ಸಿಮ್ಯುಲೇಶನ್ ಪಾವತಿ ಮತ್ತು DPDP ಒಪ್ಪಿಗೆ ಲಾಗ್',
      backLanding: '← ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
      loginHeading: 'Paytm Raksha ಲಾಗಿನ್',
      loginSub: 'ನಿಮ್ಮ +91 ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಅಥವಾ ಇಮೇಲ್ ನಮೂದಿಸಿ.',
      tabSignIn: 'ಲಾಗಿನ್',
      tabRegister: 'ಹೊಸ ಖಾತೆ',
      demoTitle: 'ತ್ವರಿತ ಉಳಿಸಿದ ಖಾತೆಗಳು (ಒಂದು ಟ್ಯಾಪ್ ಲಾಗಿನ್)',
      demoSub: 'ಡೆಮೊ ಪಾಸ್‌ವರ್ಡ್: RakshaDemo@2026'
    }
  };

  function renderLanding(root, app) {
    const c = COPY[app.lang] || COPY.en;
    root.innerHTML = `
      <section>
        <div class="landing-split">
          <div class="card hero" style="padding:30px 26px">
            <span class="upi-chip">🛡️ ${esc(c.badge)}</span>
            <h1 style="margin:14px 0 10px;font-size:clamp(28px,4vw,42px);line-height:1.1;letter-spacing:-0.03em">${esc(c.heroTitle)}</h1>
            <p style="margin:0 0 22px;max-width:60ch;font-size:15.5px;line-height:1.65">${esc(c.heroSub)}</p>
            <div style="display:flex;gap:12px;flex-wrap:wrap">
              <button type="button" class="btn btn-primary" id="landingSignInBtn">${esc(c.signInCta)}</button>
              <button type="button" class="btn btn-acc" id="landingRegisterBtn">${esc(c.registerCta)}</button>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:18px;font-size:12.5px;color:#cfeaff">
              <span>✓ UPI-first Checkout</span>
              <span>✓ Zero Pre-ticked Add-ons</span>
              <span>✓ EN / हिन्दी / ಕನ್ನಡ</span>
            </div>
          </div>

          <!-- Payment App Checkout Preview Card -->
          <div class="card" style="padding:20px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <div style="display:flex;align-items:center;gap:10px">
                <div class="tx-avatar" style="background:linear-gradient(135deg,#06265a,#00baf2)">₹</div>
                <div>
                  <strong style="color:var(--navy)">Paytm Checkout Preview</strong>
                  <div class="mute" style="font-size:12px">Mysuru → Bengaluru · 10:30 PM</div>
                </div>
              </div>
              <span class="badge ok">UPI Ready</span>
            </div>

            <div class="card" style="padding:12px;margin-bottom:10px">
              <div class="row-kv"><span>Sleeper Bus Ticket</span><b>₹450</b></div>
              <div class="row-kv"><span>Optional Trip Accident Cover</span><span class="badge cyan">+₹9 (Unticked)</span></div>
              <div class="row-kv"><strong>Total Payable</strong><strong style="color:var(--navy)">₹450</strong></div>
            </div>

            <div class="alert ok" style="margin-top:0;font-size:12.5px">
              <strong>Ethical AI Rule:</strong> Cover is offered once for high-risk overnight travel—never auto-added, and silenced completely during medical bills.
            </div>
          </div>
        </div>

        <h2 style="margin:6px 0 12px;color:var(--navy);font-size:21px">${esc(c.tracksTitle)}</h2>
        <div class="grid grid-3" style="margin-bottom:18px">
          <div class="card">
            <div class="service-icon" style="background:linear-gradient(135deg,#07346f,#00baf2)">🏪</div>
            <h3 style="margin-top:10px">${esc(c.t1Title)}</h3>
            <p class="mute" style="margin:0">${esc(c.t1Desc)}</p>
          </div>
          <div class="card">
            <div class="service-icon" style="background:linear-gradient(135deg,#065f46,#10b981)">👨‍👩‍👧</div>
            <h3 style="margin-top:10px">${esc(c.t2Title)}</h3>
            <p class="mute" style="margin:0">${esc(c.t2Desc)}</p>
          </div>
          <div class="card">
            <div class="service-icon" style="background:linear-gradient(135deg,#9a3412,#f59e0b)">⚡</div>
            <h3 style="margin-top:10px">${esc(c.t3Title)}</h3>
            <p class="mute" style="margin:0">${esc(c.t3Desc)}</p>
          </div>
        </div>

        <div class="card">
          <h3 style="margin-top:0">${esc(c.extraTitle)}</h3>
          <div class="grid grid-3">
            <div class="alert info" style="margin-top:0">${esc(c.e1)}</div>
            <div class="alert ok" style="margin-top:0">${esc(c.e2)}</div>
            <div class="alert warn" style="margin-top:0">${esc(c.e3)}</div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('landingSignInBtn')?.addEventListener('click', () => app.openLoginPage('signin'));
    document.getElementById('landingRegisterBtn')?.addEventListener('click', () => app.openLoginPage('register'));
  }

  let authTab = 'signin';

  function renderLogin(root, app, initialMode) {
    if (initialMode === 'signin' || initialMode === 'register') authTab = initialMode;
    const c = COPY[app.lang] || COPY.en;

    root.innerHTML = `
      <section style="max-width:480px;margin:8px auto">
        <div style="margin-bottom:12px">
          <button type="button" class="btn btn-secondary btn-sm" id="backToLandingBtn">${esc(c.backLanding)}</button>
        </div>

        <div class="card" style="padding:26px">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
            <div class="brand-mark" style="width:44px;height:44px">₹</div>
            <div>
              <h1 style="margin:0;font-size:22px;color:var(--navy)">${esc(c.loginHeading)}</h1>
              <div class="mute" style="font-size:12.5px">${esc(c.loginSub)}</div>
            </div>
          </div>

          ${app.intendedRoute && app.intendedRoute !== 'dashboard' ? `
            <div class="alert info" style="margin-top:0;margin-bottom:14px">
              Login to continue to <strong>${esc(app.intendedRoute.toUpperCase())}</strong>.
            </div>
          ` : ''}

          <div style="display:flex;gap:8px;margin-bottom:16px">
            <button type="button" class="btn btn-sm ${authTab === 'signin' ? 'btn-navy' : 'btn-secondary'}" style="flex:1" data-auth-tab="signin">${esc(c.tabSignIn)}</button>
            <button type="button" class="btn btn-sm ${authTab === 'register' ? 'btn-navy' : 'btn-secondary'}" style="flex:1" data-auth-tab="register">${esc(c.tabRegister)}</button>
          </div>

          ${authTab === 'signin' ? `
            <form id="pageLoginForm">
              <div class="field">
                <label for="loginIdentifier">Mobile Number (+91) or Email</label>
                <input class="input" id="loginIdentifier" name="identifier" placeholder="+91 98450 44556 or lakshmi@family.demo" required>
              </div>
              <div class="field">
                <label for="loginPassword">Password / Passcode</label>
                <input class="input" id="loginPassword" type="password" name="password" placeholder="••••••••" required>
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%">Continue Securely</button>
            </form>
          ` : `
            <form id="pageRegisterForm">
              <div class="field">
                <label for="regName">Full Name (as per KYC / Bank)</label>
                <input class="input" id="regName" name="fullName" placeholder="e.g. Suresh Patil" required>
              </div>
              <div class="grid grid-2">
                <div class="field">
                  <label for="regPhone">Mobile Number</label>
                  <input class="input" id="regPhone" name="phone" placeholder="+91 98765 43210" required>
                </div>
                <div class="field">
                  <label for="regRole">Account Type</label>
                  <select class="input" id="regRole" name="role">
                    <option value="customer">Customer (UPI User)</option>
                    <option value="merchant">Shopkeeper (Paytm Business)</option>
                  </select>
                </div>
              </div>
              <div class="field">
                <label for="regEmail">Email Address</label>
                <input class="input" id="regEmail" type="email" name="email" placeholder="suresh@shop.in" required>
              </div>
              <div class="field">
                <label for="regPass">Create Password (min 8 chars)</label>
                <input class="input" id="regPass" type="password" name="password" minlength="8" required>
              </div>
              <button type="submit" class="btn btn-acc" style="width:100%">Create Account & Verify</button>
            </form>
          `}

          <div style="margin-top:18px;border-top:1px solid var(--line-subtle);padding-top:14px">
            <strong style="font-size:13px;color:var(--navy)">${esc(c.demoTitle)}</strong>
            <div class="mute" style="font-size:11.5px;margin:2px 0 10px">${esc(c.demoSub)}</div>
            <div style="display:grid;gap:8px">
              <button type="button" class="saved-account-btn" data-demo-login="customer">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="tx-avatar" style="background:#0a8f5a">LD</span>
                  <div>
                    <strong>Lakshmi Devi</strong>
                    <div class="mute" style="font-size:12px">+91 98450 44556 · lakshmi@okpaytm</div>
                  </div>
                </div>
                <span class="badge ok">Customer</span>
              </button>
              <button type="button" class="saved-account-btn" data-demo-login="merchant">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="tx-avatar" style="background:#006da8">RG</span>
                  <div>
                    <strong>Ramesh Gowda (Kirana POSP)</strong>
                    <div class="mute" style="font-size:12px">+91 98450 11223 · ramesh.kirana@paytm</div>
                  </div>
                </div>
                <span class="badge cyan">Merchant</span>
              </button>
              <button type="button" class="saved-account-btn" data-demo-login="admin">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="tx-avatar" style="background:#06265a">VR</span>
                  <div>
                    <strong>Vikram Rao</strong>
                    <div class="mute" style="font-size:12px">+91 98800 00001 · Compliance Console</div>
                  </div>
                </div>
                <span class="badge">Admin</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('backToLandingBtn')?.addEventListener('click', () => app.openLandingPage());
    root.querySelectorAll('[data-auth-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        authTab = b.dataset.authTab;
        renderLogin(root, app, authTab);
      });
    });

    root.querySelectorAll('[data-demo-login]').forEach((b) => {
      b.addEventListener('click', () => app.switchDemoPersona(b.dataset.demoLogin));
    });

    document.getElementById('pageLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await post('/api/auth/login', Object.fromEntries(fd.entries()));
        setToken(res.token);
        app.completeLogin(res.user);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('pageRegisterForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await post('/api/auth/register', Object.fromEntries(fd.entries()));
        setToken(res.token);
        app.completeLogin(res.user);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  return { renderLanding, renderLogin };
})();
