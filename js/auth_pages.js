window.RakshaAuthPages = (() => {
  const { post, esc, toast, setToken } = window.RakshaApi;

  const COPY = {
    en: {
      badge: 'Paytm Kavach · Insurance made clearer',
      heroTitle: 'Your life is not one-size-fits-all.',
      heroSub: 'A shop owner’s stock. A family’s protection. A journey’s accident cover. Explore each in its own place, without mixing one into another.',
      signInCta: 'Sign In',
      registerCta: 'Create Account',
      tracksTitle: 'Choose cover that fits your needs',
      tracksLabel: 'Coverage options',
      tracksSub: 'Separate experiences for shop owners, families, and travelers.',
      t1Tag: 'FOR SHOP OWNERS',
      t1Title: 'Shop Stock Protection',
      t1Desc: 'Review an editable stock estimate and explore fire and burglary cover for your shop.',
      t2Tag: 'FOR FAMILIES',
      t2Title: 'Family Protection',
      t2Desc: 'Understand benefits, waiting periods, exclusions, and claim documents with a voice and policy assistant.',
      t3Tag: 'FOR TRAVELERS',
      t3Title: 'Optional Trip Protection',
      t3Desc: 'Explore accident cover for eligible journeys. It is never added without your consent.',
      proof1: 'Clear coverage information',
      proof2: 'Your choice at checkout',
      proof3: 'English · हिन्दी · ಕನ್ನಡ',
      extraTitle: 'Clear information. Your choice.',
      e1: 'View policy summaries and keep track of renewal dates.',
      e2: 'Prepare claim documents with a checklist. The insurer makes the final decision.',
      e3: 'Review consent and payment details before purchase. Checkout is a demo.',
      backLanding: '← Back to Welcome',
      loginHeading: 'Login to Paytm Kavach',
      loginSub: 'Enter your +91 mobile number or email to open your UPI & Insurance home.',
      tabSignIn: 'Login',
      tabRegister: 'Create Account',
      demoTitle: 'Quick Saved Accounts (1-Tap Demo Login)',
      demoSub: 'Manual password for demo accounts: RakshaDemo@2026'
    },
    hi: {
      badge: 'Paytm Kavach · बीमा अब और स्पष्ट',
      heroTitle: 'हर ज़िंदगी अलग है। सुरक्षा भी।',
      heroSub: 'दुकान का स्टॉक, परिवार की सुरक्षा और यात्रा का दुर्घटना कवर—हर ज़रूरत के लिए अलग अनुभव, बिना किसी कवर को मिलाए।',
      signInCta: 'लॉगिन करें',
      registerCta: 'खाता बनाएँ',
      tracksTitle: 'अपनी ज़रूरत के अनुसार कवर चुनें',
      tracksLabel: 'कवरेज विकल्प',
      tracksSub: 'दुकानदारों, परिवारों और यात्रियों के लिए अलग अनुभव।',
      t1Tag: 'दुकानदारों के लिए',
      t1Title: 'दुकान के स्टॉक की सुरक्षा',
      t1Desc: 'अपने स्टॉक का अनुमान देखें और दुकान के लिए आग व चोरी के कवर को समझें।',
      t2Tag: 'परिवारों के लिए',
      t2Title: 'परिवार की सुरक्षा',
      t2Desc: 'आवाज़ और पॉलिसी सहायक से लाभ, प्रतीक्षा अवधि, अपवाद और क्लेम दस्तावेज़ समझें।',
      t3Tag: 'यात्रियों के लिए',
      t3Title: 'वैकल्पिक यात्रा सुरक्षा',
      t3Desc: 'योग्य यात्राओं के लिए दुर्घटना कवर देखें। आपकी सहमति के बिना यह नहीं जुड़ता।',
      proof1: 'कवर की स्पष्ट जानकारी',
      proof2: 'चेकआउट पर आपकी पसंद',
      proof3: 'अंग्रेज़ी · हिन्दी · ಕನ್ನಡ',
      extraTitle: 'स्पष्ट जानकारी। आपकी पसंद।',
      e1: 'पॉलिसी सारांश देखें और नवीनीकरण की तारीखें जानें।',
      e2: 'चेकलिस्ट से क्लेम दस्तावेज़ तैयार करें। अंतिम निर्णय बीमाकर्ता लेता है।',
      e3: 'खरीदने से पहले सहमति और भुगतान विवरण देखें। चेकआउट डेमो है।',
      backLanding: '← स्वागत पेज पर लौटें',
      loginHeading: 'Paytm Kavach लॉगिन',
      loginSub: 'अपना +91 मोबाइल नंबर या ईमेल दर्ज करें।',
      tabSignIn: 'लॉगिन',
      tabRegister: 'नया खाता',
      demoTitle: 'त्वरित सेव्ड अकाउंट (एक टैप लॉगिन)',
      demoSub: 'डेमो पासवर्ड: RakshaDemo@2026'
    },
    kn: {
      badge: 'Paytm Kavach · ವಿಮೆಯ ಸ್ಪಷ್ಟ ಮಾಹಿತಿ',
      heroTitle: 'ಪ್ರತಿಯೊಬ್ಬರ ಬದುಕು ವಿಭಿನ್ನ. ರಕ್ಷಣೆಯೂ ಹಾಗೆಯೇ.',
      heroSub: 'ಅಂಗಡಿಯ ಸ್ಟಾಕ್, ಕುಟುಂಬದ ರಕ್ಷಣೆ ಮತ್ತು ಪ್ರಯಾಣದ ಅಪಘಾತ ಕವರ್—ಪ್ರತಿಯೊಂದಕ್ಕೂ ಪ್ರತ್ಯೇಕ ಅನುಭವ, ಒಂದನ್ನೊಂದು ಬೆರೆಸದೆ.',
      signInCta: 'ಲಾಗಿನ್',
      registerCta: 'ಖಾತೆ ತೆರೆಯಿರಿ',
      tracksTitle: 'ನಿಮ್ಮ ಅಗತ್ಯಕ್ಕೆ ತಕ್ಕ ಕವರ್ ಆಯ್ಕೆಮಾಡಿ',
      tracksLabel: 'ಕವರ್ ಆಯ್ಕೆಗಳು',
      tracksSub: 'ಅಂಗಡಿ ಮಾಲೀಕರು, ಕುಟುಂಬಗಳು ಮತ್ತು ಪ್ರಯಾಣಿಕರಿಗೆ ಪ್ರತ್ಯೇಕ ಅನುಭವ.',
      t1Tag: 'ಅಂಗಡಿ ಮಾಲೀಕರಿಗೆ',
      t1Title: 'ಅಂಗಡಿ ಸ್ಟಾಕ್ ರಕ್ಷಣೆ',
      t1Desc: 'ಸ್ಟಾಕ್ ಅಂದಾಜು ಪರಿಶೀಲಿಸಿ; ಅಂಗಡಿಗೆ ಬೆಂಕಿ ಮತ್ತು ಕಳ್ಳತನದ ಕವರ್ ತಿಳಿಯಿರಿ.',
      t2Tag: 'ಕುಟುಂಬಗಳಿಗೆ',
      t2Title: 'ಕುಟುಂಬ ರಕ್ಷಣೆ',
      t2Desc: 'ಧ್ವನಿ ಮತ್ತು ಪಾಲಿಸಿ ಸಹಾಯದಿಂದ ಪ್ರಯೋಜನಗಳು, ಕಾಯುವ ಅವಧಿ, ವಿನಾಯಿತಿಗಳು ಮತ್ತು ಕ್ಲೇಮ್ ದಾಖಲೆಗಳನ್ನು ತಿಳಿಯಿರಿ.',
      t3Tag: 'ಪ್ರಯಾಣಿಕರಿಗೆ',
      t3Title: 'ಐಚ್ಛಿಕ ಪ್ರಯಾಣ ರಕ್ಷಣೆ',
      t3Desc: 'ಅರ್ಹ ಪ್ರಯಾಣಗಳಿಗೆ ಅಪಘಾತ ಕವರ್ ನೋಡಿ. ನಿಮ್ಮ ಒಪ್ಪಿಗೆಯಿಲ್ಲದೆ ಸೇರಿಸಲಾಗುವುದಿಲ್ಲ.',
      proof1: 'ಕವರ್ ಬಗ್ಗೆ ಸ್ಪಷ್ಟ ಮಾಹಿತಿ',
      proof2: 'ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಆಯ್ಕೆ',
      proof3: 'ಇಂಗ್ಲಿಷ್ · हिन्दी · ಕನ್ನಡ',
      extraTitle: 'ಸ್ಪಷ್ಟ ಮಾಹಿತಿ. ನಿಮ್ಮ ಆಯ್ಕೆ.',
      e1: 'ಪಾಲಿಸಿ ಸಾರಾಂಶ ನೋಡಿ ಮತ್ತು ನವೀಕರಣ ದಿನಾಂಕಗಳನ್ನು ತಿಳಿಯಿರಿ.',
      e2: 'ಚೆಕ್‌ಲಿಸ್ಟ್‌ನಿಂದ ಕ್ಲೇಮ್ ದಾಖಲೆ ಸಿದ್ಧಪಡಿಸಿ. ಅಂತಿಮ ನಿರ್ಧಾರ ವಿಮಾ ಸಂಸ್ಥೆಯದು.',
      e3: 'ಖರೀದಿಗೂ ಮೊದಲು ಒಪ್ಪಿಗೆ ಮತ್ತು ಪಾವತಿ ವಿವರ ಪರಿಶೀಲಿಸಿ. ಚೆಕ್‌ಔಟ್ ಡೆಮೋ ಆಗಿದೆ.',
      backLanding: '← ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
      loginHeading: 'Paytm Kavach ಲಾಗಿನ್',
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
      <section class="landing-page">
        <div class="landing-hero">
          <div class="landing-hero-main">
            <div class="landing-hero-copy">
              <h1 class="landing-title">${esc(c.heroTitle)}</h1>
              <p class="landing-subtitle">${esc(c.heroSub)}</p>
              <div class="landing-actions">
                <button type="button" class="btn btn-primary" id="landingSignInBtn">${esc(c.signInCta)}</button>
                <button type="button" class="btn landing-secondary-btn" id="landingRegisterBtn">${esc(c.registerCta)}</button>
              </div>
              <div class="landing-proof-points">
                <span><b aria-hidden="true">✓</b>${esc(c.proof1)}</span>
                <span><b aria-hidden="true">✓</b>${esc(c.proof2)}</span>
                <span><b aria-hidden="true">✓</b>${esc(c.proof3)}</span>
              </div>
            </div>

            <div class="landing-constellation" aria-hidden="true">
              <div class="landing-orbit landing-orbit-one"></div>
              <div class="landing-orbit landing-orbit-two"></div>
              <div class="landing-constellation-core">
                <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M24 5 39 11v11c0 10-6.2 16.8-15 21-8.8-4.2-15-11-15-21V11l15-6Z"/><path d="m17 24 5 5 10-11"/></svg>
                <span>KAVACH</span>
              </div>
              <div class="landing-orbit-node landing-node-shop">
                <span class="landing-node-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10v10h16V10"/><path d="m3 9 2-5h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-6h6v6"/></svg></span>
                <span>${esc(c.t1Tag)}</span>
              </div>
              <div class="landing-orbit-node landing-node-family">
                <span class="landing-node-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20"/><circle cx="17" cy="9" r="2.3"/><path d="M16.5 14a4.5 4.5 0 0 1 4 4.5V20"/></svg></span>
                <span>${esc(c.t2Tag)}</span>
              </div>
              <div class="landing-orbit-node landing-node-trip">
                <span class="landing-node-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 19V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v12"/><path d="M5 11h14M8 15h.01M16 15h.01M9 20h6"/><path d="M9 4V2m6 2V2"/></svg></span>
                <span>${esc(c.t3Tag)}</span>
              </div>
              <div class="landing-constellation-caption">${esc(c.tracksSub)}</div>
            </div>
          </div>

        </div>

        <section class="landing-features" aria-labelledby="landingFeaturesTitle">
          <div class="landing-section-heading">
            <div>
              <span class="landing-section-label">${esc(c.tracksLabel)}</span>
              <h2 id="landingFeaturesTitle">${esc(c.tracksTitle)}</h2>
              <p>${esc(c.tracksSub)}</p>
            </div>
          </div>
          <div class="landing-feature-grid">
            <article class="card landing-feature-card">
              <div class="landing-feature-top">
                <span class="landing-feature-icon shop" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10v10h16V10"/><path d="m3 9 2-5h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-6h6v6"/></svg>
                </span>
                <span class="landing-feature-tag">${esc(c.t1Tag)}</span>
              </div>
              <h3>${esc(c.t1Title)}</h3>
              <p>${esc(c.t1Desc)}</p>
            </article>
            <article class="card landing-feature-card">
              <div class="landing-feature-top">
                <span class="landing-feature-icon family" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20"/><circle cx="17" cy="9" r="2.3"/><path d="M16.5 14a4.5 4.5 0 0 1 4 4.5V20"/></svg>
                </span>
                <span class="landing-feature-tag">${esc(c.t2Tag)}</span>
              </div>
              <h3>${esc(c.t2Title)}</h3>
              <p>${esc(c.t2Desc)}</p>
            </article>
            <article class="card landing-feature-card">
              <div class="landing-feature-top">
                <span class="landing-feature-icon trip" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 19V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v12"/><path d="M5 11h14M8 15h.01M16 15h.01M9 20h6"/><path d="M9 4V2m6 2V2"/></svg>
                </span>
                <span class="landing-feature-tag">${esc(c.t3Tag)}</span>
              </div>
              <h3>${esc(c.t3Title)}</h3>
              <p>${esc(c.t3Desc)}</p>
            </article>
          </div>
        </section>

        <section class="landing-principles" aria-labelledby="landingPrinciplesTitle">
          <h2 id="landingPrinciplesTitle">${esc(c.extraTitle)}</h2>
          <div class="landing-principle-grid">
            <div><span aria-hidden="true">01</span><p>${esc(c.e1)}</p></div>
            <div><span aria-hidden="true">02</span><p>${esc(c.e2)}</p></div>
            <div><span aria-hidden="true">03</span><p>${esc(c.e3)}</p></div>
          </div>
        </section>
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
                    <option value="family">Family Coverage</option>
                    <option value="individual">Individual / Accident Coverage</option>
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
              <button type="button" class="saved-account-btn" data-demo-login="individual">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="tx-avatar" style="background:#b45309">AM</span>
                  <div>
                    <strong>Arjun Mehta</strong>
                    <div class="mute" style="font-size:12px">+91 98450 77890 · Personal accident</div>
                  </div>
                </div>
                <span class="badge warn">Individual</span>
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
