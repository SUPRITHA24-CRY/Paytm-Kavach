(() => {
  const { get, post, esc, inr, toast, setToken } = window.RakshaApi;

  const query = new URLSearchParams(location.search);
  const initialTrack = query.get('track');
  const initialPage = query.get('page');
  const savedLang = localStorage.getItem('raksha_lang');
  const rawLang = query.get('lang') || savedLang || 'en';
  const initialLang = ['en', 'hi', 'kn'].includes(rawLang) ? rawLang : 'en';

  const app = {
    route: ['shop', 'family', 'moment', 'wallet', 'claims', 'admin', 'dashboard'].includes(initialTrack)
      ? initialTrack
      : 'dashboard',
    publicPage: ['login', 'register'].includes(initialPage) ? initialPage : 'landing',
    intendedRoute: ['shop', 'family', 'moment', 'wallet', 'claims', 'admin'].includes(initialTrack) ? initialTrack : 'dashboard',
    lang: initialLang,
    // Full view (every track) is the default. Add ?pitch=1 for the shop-only pitch view.
    pitchMode: query.get('pitch') === '1',
    presenterMode: query.get('pitch') !== '1' && query.get('mode') === 'presenter',
    user: null,
    authenticated: false,
    status: null,

    getDefaultRoute(user = this.user) {
      if (!user) return 'dashboard';
      if (user.role === 'admin') return 'admin';
      if (user.role === 'merchant') return 'shop';
      return user.coverageType === 'individual' ? 'moment' : 'family';
    },

    isRouteAllowed(route) {
      if (!this.user) return false;
      if (this.user.role === 'admin') return route === 'admin';
      if (this.user.role === 'merchant') return ['shop', 'wallet', 'claims'].includes(route);
      if (this.user.coverageType === 'individual') return ['moment', 'wallet', 'claims'].includes(route);
      return ['family', 'wallet', 'claims'].includes(route);
    },

    async init() {
      document.documentElement.lang = this.lang;
      this.bindGlobalControls();
      await Promise.all([this.loadStatus(), this.loadMe()]);
      this.syncHeader();
      this.renderRoute();
    },

    async loadStatus() {
      try {
        this.status = await get('/api/config/status');
      } catch {
        // Non-fatal
      }
    },

    async loadMe() {
      try {
        const res = await get('/api/auth/me');
        this.authenticated = Boolean(res.authenticated && res.user);
        this.user = this.authenticated ? res.user : null;
      } catch {
        this.authenticated = false;
        this.user = null;
      }
    },

    syncHeader() {
      const { t } = window.RakshaI18n;
      document.documentElement.lang = this.lang;

      const brandSub = document.querySelector('.brand-sub');
      if (brandSub) brandSub.textContent = t(this.lang, 'brandSub');

      const mainNav = document.getElementById('mainNav');
      const mobileBottomNav = document.getElementById('mobileBottomNav');
      const publicControls = document.getElementById('publicAuthControls');
      const authedControls = document.getElementById('authedControls');
      const presBtn = document.getElementById('togglePresenterBtn');
      const fabBtn = document.getElementById('fabAssistantBtn');

      document.body.classList.toggle('landing-public', !this.authenticated && this.publicPage === 'landing');
      if (mainNav) mainNav.classList.toggle('hidden', !this.authenticated);
      if (mobileBottomNav) mobileBottomNav.classList.toggle('hidden', !this.authenticated);
      if (publicControls) publicControls.classList.toggle('hidden', this.authenticated);
      if (authedControls) authedControls.classList.toggle('hidden', !this.authenticated);
      if (presBtn) presBtn.classList.toggle('hidden', true);
      document.body.classList.toggle('pitch-mode', this.pitchMode);
      document.querySelectorAll('[data-route]').forEach((el) => {
        const hiddenForAccount = this.authenticated && !this.isRouteAllowed(el.dataset.route);
        const hiddenForPitch = this.pitchMode && ['family', 'moment'].includes(el.dataset.route);
        el.classList.toggle('hidden', hiddenForAccount || hiddenForPitch);
      });
      if (fabBtn) fabBtn.classList.toggle('hidden', !this.authenticated);
      if (!this.authenticated) this.toggleDrawer(false);

      document.querySelectorAll('[data-route]').forEach((btn) => {
        btn.setAttribute('aria-selected', String(!this.presenterMode && btn.dataset.route === this.route));
        if (btn.closest('#mainNav')) {
          const label = t(this.lang, `nav.${btn.dataset.route}`);
          if (label) btn.textContent = label;
        }
      });
      document.querySelectorAll('[data-global-lang]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.globalLang === this.lang));
      });
      if (presBtn) {
        presBtn.setAttribute('aria-pressed', String(this.presenterMode));
        presBtn.textContent = t(this.lang, 'presenterMode');
      }

      if (fabBtn) fabBtn.innerHTML = `<span>${esc(t(this.lang, 'fab'))}</span>`;
      const drawerTitle = document.querySelector('#assistantDrawer strong');
      if (drawerTitle) drawerTitle.textContent = t(this.lang, 'drawerTitle');
      const drawerSub = document.querySelector('#assistantDrawer .mute');
      if (drawerSub) drawerSub.textContent = t(this.lang, 'drawerSub');
      const closeBtn = document.getElementById('closeDrawerBtn');
      if (closeBtn) closeBtn.textContent = t(this.lang, 'close');
      const drawerInput = document.getElementById('drawerChatInput');
      if (drawerInput) drawerInput.placeholder = t(this.lang, 'drawerPlaceholder');
      const drawerSubmit = document.querySelector('#drawerChatForm button[type="submit"]');
      if (drawerSubmit) drawerSubmit.textContent = t(this.lang, 'drawerAsk');
      const firstBotBubble = document.querySelector('#drawerChatBox .chat-bubble.bot');
      if (firstBotBubble && document.querySelectorAll('#drawerChatBox .chat-bubble').length === 1) {
        firstBotBubble.textContent = t(this.lang, 'drawerWelcome');
      }

      const authBtn = document.getElementById('authStatusBtn');
      if (authBtn && this.user) {
        authBtn.textContent = `${this.user.fullName.split(' ')[0]} (${this.user.role})`;
      }
    },

    openLandingPage() {
      this.publicPage = 'landing';
      const u = new URL(location.href);
      u.searchParams.delete('page');
      history.replaceState(null, '', u.pathname + u.search);
      this.syncHeader();
      this.renderRoute();
    },

    openLoginPage(mode = 'signin') {
      this.publicPage = mode === 'register' ? 'register' : 'login';
      const u = new URL(location.href);
      u.searchParams.set('page', this.publicPage);
      history.replaceState(null, '', u.pathname + u.search);
      this.syncHeader();
      this.renderRoute();
    },

    completeLogin(user) {
      this.user = user;
      this.authenticated = true;
      const requestedRoute = this.intendedRoute;
      this.route = requestedRoute && this.isRouteAllowed(requestedRoute)
        ? requestedRoute
        : this.getDefaultRoute(user);
      this.intendedRoute = 'dashboard';
      const u = new URL(location.href);
      u.searchParams.delete('page');
      if (this.route === 'dashboard') u.searchParams.delete('track');
      else u.searchParams.set('track', this.route);
      history.replaceState(null, '', u.pathname + u.search);
      this.closeModal();
      this.syncHeader();
      toast(`Welcome, ${user.fullName}!`, 'ok');
      this.renderRoute();
    },

    async logout() {
      try {
        await post('/api/auth/logout', {});
      } catch {
        // Ignore network errors on logout
      }
      setToken('');
      this.user = null;
      this.authenticated = false;
      this.presenterMode = false;
      this.route = 'dashboard';
      this.publicPage = 'landing';
      const u = new URL(location.href);
      u.searchParams.delete('track');
      u.searchParams.delete('mode');
      u.searchParams.delete('page');
      history.replaceState(null, '', u.pathname + u.search);
      this.syncHeader();
      toast('Signed out.', 'info');
      this.renderRoute();
    },

    setLanguage(nextLang) {
      if (!['en', 'hi', 'kn'].includes(nextLang)) return;
      this.lang = nextLang;
      localStorage.setItem('raksha_lang', nextLang);
      const u = new URL(location.href);
      u.searchParams.set('lang', nextLang);
      history.replaceState(null, '', u.pathname + u.search);
      this.syncHeader();
      this.renderRoute();
      toast(window.RakshaI18n.t(nextLang, 'langChanged'), 'info');
    },

    navigate(route) {
      if (!this.authenticated) {
        this.intendedRoute = route;
        this.openLoginPage('signin');
        return;
      }
      if (!this.isRouteAllowed(route)) {
        toast('This coverage workspace is not available for your account type.', 'info');
        return;
      }
      this.presenterMode = false;
      this.route = route;
      const u = new URL(location.href);
      if (route === 'dashboard') u.searchParams.delete('track');
      else u.searchParams.set('track', route);
      u.searchParams.set('lang', this.lang);
      u.searchParams.delete('mode');
      history.replaceState(null, '', u.pathname + u.search);
      this.syncHeader();
      this.renderRoute();
    },

    renderRoute() {
      const root = document.getElementById('appRoot');
      if (!root) return;
      if (!this.authenticated) {
        if (this.publicPage === 'login' || this.publicPage === 'register') {
          window.RakshaAuthPages.renderLogin(root, this, this.publicPage === 'register' ? 'register' : 'signin');
        } else {
          window.RakshaAuthPages.renderLanding(root, this);
        }
        return;
      }
      if (!this.isRouteAllowed(this.route)) {
        this.route = this.getDefaultRoute();
        const u = new URL(location.href);
        u.searchParams.set('track', this.route);
        u.searchParams.delete('mode');
        history.replaceState(null, '', u.pathname + u.search);
        this.syncHeader();
      }
      if (this.presenterMode && !this.pitchMode) {
        window.RakshaPresenter.render(root, this);
        return;
      }
      if (this.pitchMode && ['family', 'moment'].includes(this.route)) this.route = 'dashboard';
      const views = {
        dashboard: window.RakshaDashboard,
        shop: window.RakshaShop,
        family: window.RakshaFamily,
        moment: window.RakshaMoment,
        wallet: window.RakshaWallet,
        claims: window.RakshaClaims,
        admin: window.RakshaAdmin
      };
      const target = views[this.route] || window.RakshaDashboard;
      target.render(root, this);
    },

    async switchDemoPersona(role) {
      try {
        const res = await post('/api/auth/demo-switch', { role });
        setToken(res.token);
        this.completeLogin(res.user);
      } catch (err) {
        toast(err.message, 'error');
      }
    },

    toggleDrawer(force) {
      const drawer = document.getElementById('assistantDrawer');
      const fab = document.getElementById('fabAssistantBtn');
      if (!drawer || !fab) return;
      const open = typeof force === 'boolean' ? force : drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !open);
      fab.setAttribute('aria-expanded', String(open));
      if (open) {
        setTimeout(() => document.getElementById('drawerChatInput')?.focus(), 50);
      }
    },

    async askDrawerAssistant(question) {
      const box = document.getElementById('drawerChatBox');
      if (!question || !box) return;
      box.insertAdjacentHTML('beforeend', `<div class="chat-bubble user">${esc(question)}</div>`);
      const thinkingId = `thinking_${Date.now()}`;
      box.insertAdjacentHTML('beforeend', `<div class="chat-bubble bot" id="${thinkingId}">Thinking…</div>`);
      box.scrollTop = box.scrollHeight;
      try {
        const res = await post('/api/assistant/chat', { question, lang: this.lang });
        const el = document.getElementById(thinkingId);
        if (el) {
          el.innerHTML = `${esc(res.answer)}${res.flagWaitingPeriod ? '<div class="alert warn" style="margin-top:6px;padding:5px 9px;font-size:12px">Waiting period / exclusion applies</div>' : ''}`;
        }
      } catch (err) {
        const el = document.getElementById(thinkingId);
        if (el) el.textContent = `Could not reach Kavach AI: ${err.message}`;
      }
      box.scrollTop = box.scrollHeight;
    },

    openModal(html) {
      const backdrop = document.getElementById('modalBackdrop');
      const card = document.getElementById('modalCard');
      if (!backdrop || !card) return;
      card.innerHTML = html;
      backdrop.classList.remove('hidden');
    },

    closeModal() {
      document.getElementById('modalBackdrop')?.classList.add('hidden');
    },

    openAuthModal() {
      this.openModal(`
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h2 style="margin:0">Account & Demo Personas</h2>
          <button type="button" class="btn btn-secondary btn-sm" id="modalCloseBtn">Close</button>
        </div>

        <div class="alert info" style="margin-top:0;margin-bottom:14px">
          <strong>Quick Demo Personas:</strong> Switch roles instantly to inspect Merchant, Customer, or Admin workflows (password for demo accounts: <code>RakshaDemo@2026</code>).
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button type="button" class="btn btn-sm btn-secondary" data-demo-role="customer">Lakshmi (Customer)</button>
            <button type="button" class="btn btn-sm btn-secondary" data-demo-role="individual">Arjun (Individual Accident)</button>
            <button type="button" class="btn btn-sm btn-secondary" data-demo-role="merchant">Ramesh (Merchant)</button>
            <button type="button" class="btn btn-sm btn-navy" data-demo-role="admin">Vikram (Admin)</button>
          </div>
        </div>

        <form id="loginForm">
          <h3 style="margin:0 0 8px">Sign In</h3>
          <div class="field"><label>Email</label><input class="input" type="email" name="email" placeholder="lakshmi@family.demo" required></div>
          <div class="field"><label>Password</label><input class="input" type="password" name="password" placeholder="••••••••" required></div>
          <button type="submit" class="btn btn-primary" style="width:100%">Sign In</button>
        </form>

        <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">

        <form id="registerForm">
          <h3 style="margin:0 0 8px">Create New Account</h3>
          <div class="field"><label>Full Name</label><input class="input" name="fullName" required></div>
          <div class="grid grid-2">
            <div class="field"><label>Email</label><input class="input" type="email" name="email" required></div>
            <div class="field"><label>Role</label><select class="input" name="role"><option value="customer">Customer</option><option value="merchant">Shopkeeper</option></select></div>
          </div>
          <div class="field"><label>Password (8+ chars)</label><input class="input" type="password" name="password" minlength="8" required></div>
          <button type="submit" class="btn btn-navy" style="width:100%">Register</button>
        </form>
      `);

      document.getElementById('modalCloseBtn')?.addEventListener('click', () => this.closeModal());
      document.querySelectorAll('[data-demo-role]').forEach((b) => {
        b.addEventListener('click', () => this.switchDemoPersona(b.dataset.demoRole));
      });

      document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await post('/api/auth/login', Object.fromEntries(fd.entries()));
          setToken(res.token);
          this.user = res.user;
          this.closeModal();
          this.syncHeader();
          toast(`Signed in as ${res.user.fullName}`, 'ok');
          this.renderRoute();
        } catch (err) {
          toast(err.message, 'error');
        }
      });

      document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await post('/api/auth/register', Object.fromEntries(fd.entries()));
          setToken(res.token);
          this.user = res.user;
          this.closeModal();
          this.syncHeader();
          toast(`Welcome, ${res.user.fullName}!`, 'ok');
          this.renderRoute();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    },

    async openPaymentModal(opts) {
      const { productId, productTitle, inventoryId, metadata, onSuccess, paymentPlan } = opts;
      const showMsg = (html) => { const el = document.getElementById('payModalMsg'); if (el) el.innerHTML = html; };
      const showRetry = (reason) => {
        showMsg(`<div class="alert danger"><strong>Payment failed:</strong> ${esc(reason)}<br>Policy issued: <strong>NO</strong>. No money was taken.</div>
          <button type="button" class="btn btn-primary" id="payRetryBtn" style="width:100%;margin-top:8px">Try again (new order)</button>`);
        document.querySelectorAll('#simPaySuccessBtn, #launchRazorpayBtn, #simPayFailBtn').forEach((b) => { b.disabled = true; });
        document.getElementById('payRetryBtn')?.addEventListener('click', () => this.openPaymentModal(opts));
      };
      this.openModal(`
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h2 style="margin:0">Secure Premium Checkout</h2>
          <button type="button" class="btn btn-secondary btn-sm" id="payModalClose">Close</button>
        </div>
        <div class="card" style="background:var(--surface-soft)">Creating backend payment order…</div>
      `);
      document.getElementById('payModalClose')?.addEventListener('click', () => this.closeModal());

      try {
        const res = await post('/api/payments/create-order', { productId, inventoryId, metadata, paymentPlan });
        const order = res.order;
        const gw = res.gatewayMeta;

        this.openModal(`
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <h2 style="margin:0">Secure Premium Checkout</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="payModalClose2">Close</button>
          </div>
          <span class="badge ${gw.gateway === 'razorpay_test' ? 'ok' : 'warn'}">
            ${gw.gateway === 'razorpay_test' ? 'Razorpay Test Mode' : 'Payment Simulation Mode'}
          </span>

          <div class="card" style="background:var(--surface-soft);margin-top:12px">
            <div class="row-kv"><span>Product</span><b>${esc(productTitle)}</b></div>
            <div class="row-kv"><span>Order ID</span><code>${esc(order.gatewayOrderId)}</code></div>
            ${order.metadata?.paymentPlan === 'soundbox_daily' ? `
              <div class="row-kv"><span>Plan</span><b>Daily Soundbox deduction</b></div>
              <div class="row-kv"><span>Annual premium</span><b>${inr(order.metadata.annualPremiumInr)}</b></div>
              <div class="row-kv"><span>Daily deduction</span><b>₹${Number(order.metadata.dailyDeductionInr).toFixed(2)} × 365 days</b></div>
              <div class="row-kv"><span>Pay now (first day, rounded up)</span><strong style="font-size:20px;color:var(--navy)">${inr(order.amountInr)}</strong></div>
              <div class="mute" style="font-size:12px">After this, the daily amount is taken from your Soundbox collections. You can stop it any time from the Wallet (cover then ends when the paid days run out).</div>`
            : `<div class="row-kv"><span>Payable Premium</span><strong style="font-size:20px;color:var(--navy)">${inr(order.amountInr)}</strong></div>`}
          </div>

          <div class="alert info">
            Policy issuance happens <strong>only after</strong> payment signature & partner insurer verification.
            <br><strong>Demo only: no real money is collected.</strong> ${gw.gateway === 'razorpay_test' ? 'Razorpay is in TEST MODE; use a Razorpay test card or test UPI ID.' : 'No Razorpay test keys are set, so this checkout is simulated.'}
          </div>

          <div id="payModalMsg"></div>

          <div style="display:grid;gap:8px;margin-top:14px">
            ${gw.gateway === 'razorpay_test' ? `
              <button type="button" class="btn btn-primary" id="launchRazorpayBtn">Pay via Razorpay Test Checkout</button>
            ` : `
              <button type="button" class="btn btn-primary" id="simPaySuccessBtn">Simulate Verified Payment & Issue Policy</button>
            `}
            <button type="button" class="btn btn-danger" id="simPayFailBtn">Simulate Payment Failure</button>
          </div>
        `);

        document.getElementById('payModalClose2')?.addEventListener('click', () => this.closeModal());

        document.getElementById('simPaySuccessBtn')?.addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          showMsg('<div class="alert info">Verifying payment with the insurer…</div>');
          try {
            const verifyRes = await post('/api/payments/verify', {
              orderId: order.id,
              paymentId: `pay_sim_${Date.now()}`
            });
            toast(`Verified! Policy ${verifyRes.policy.policyNumber} issued.`, 'ok');
            this.closeModal();
            if (onSuccess) onSuccess(verifyRes.policy);
          } catch (err) {
            showRetry(err.message);
          }
        });

        document.getElementById('launchRazorpayBtn')?.addEventListener('click', async () => {
          try {
            await loadRazorpayScript();
            const rzp = new window.Razorpay({
              key: gw.keyId,
              amount: gw.amountPaise,
              currency: 'INR',
              name: 'Paytm Kavach (Test Mode)',
              description: productTitle,
              order_id: order.gatewayOrderId,
              handler: async (resp) => {
                showMsg('<div class="alert info">Verifying Razorpay test payment signature…</div>');
                try {
                  const verifyRes = await post('/api/payments/verify', {
                    orderId: order.id,
                    paymentId: resp.razorpay_payment_id,
                    signature: resp.razorpay_signature
                  });
                  toast(`Razorpay verified! Policy ${verifyRes.policy.policyNumber} issued.`, 'ok');
                  this.closeModal();
                  if (onSuccess) onSuccess(verifyRes.policy);
                } catch (err) {
                  showRetry(err.message);
                }
              },
              modal: { ondismiss: () => showMsg('<div class="alert warn">Checkout closed before payment. No policy issued. You can open it again.</div>') }
            });
            rzp.on('payment.failed', async (resp) => {
              const reason = resp?.error?.description || 'Razorpay test payment failed';
              try { await post('/api/payments/simulate-fail', { orderId: order.id, reason }); } catch { /* order may already be closed */ }
              showRetry(reason);
            });
            rzp.open();
          } catch (err) {
            showMsg(`<div class="alert danger">${esc(err.message)}</div>`);
          }
        });

        document.getElementById('simPayFailBtn')?.addEventListener('click', async () => {
          try {
            const failRes = await post('/api/payments/simulate-fail', {
              orderId: order.id,
              reason: 'Simulated UPI timeout / bank decline'
            });
            showRetry(failRes.order.failureReason);
            toast('Payment failed. No policy issued.', 'error');
          } catch (err) {
            showMsg(`<div class="alert danger">${esc(err.message)}</div>`);
          }
        });
      } catch (err) {
        this.openModal(`
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <h2 style="margin:0">Secure Premium Checkout</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="payModalClose3">Close</button>
          </div>
          <div class="alert danger"><strong>Could not start the payment.</strong> ${esc(err.message)}</div>`);
        document.getElementById('payModalClose3')?.addEventListener('click', () => this.closeModal());
        toast(err.message, 'error');
      }
    },

    bindGlobalControls() {
      document.querySelectorAll('[data-route]').forEach((btn) => {
        btn.addEventListener('click', () => this.navigate(btn.dataset.route));
      });

      document.querySelectorAll('[data-global-lang]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setLanguage(btn.dataset.globalLang);
        });
      });

      document.getElementById('togglePresenterBtn')?.addEventListener('click', () => {
        this.presenterMode = !this.presenterMode;
        this.syncHeader();
        this.renderRoute();
      });

      document.getElementById('headerLoginBtn')?.addEventListener('click', () => this.openLoginPage('signin'));
      document.getElementById('headerRegisterBtn')?.addEventListener('click', () => this.openLoginPage('register'));
      document.getElementById('logoutBtn')?.addEventListener('click', () => this.logout());
      document.getElementById('authStatusBtn')?.addEventListener('click', () => this.openAuthModal());
      document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
        if (e.target.id === 'modalBackdrop') this.closeModal();
      });

      document.getElementById('fabAssistantBtn')?.addEventListener('click', () => this.toggleDrawer());
      document.getElementById('closeDrawerBtn')?.addEventListener('click', () => this.toggleDrawer(false));

      document.querySelectorAll('[data-drawer-chip]').forEach((chip) => {
        chip.addEventListener('click', () => {
          this.askDrawerAssistant(chip.dataset.drawerChip);
        });
      });

      document.getElementById('drawerChatForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('drawerChatInput');
        const q = input?.value.trim();
        if (!q) return;
        input.value = '';
        await this.askDrawerAssistant(q);
      });
    }
  };

  function loadRazorpayScript() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load Razorpay Checkout script.'));
      document.head.appendChild(s);
    });
  }

  document.addEventListener('DOMContentLoaded', () => app.init());
})();
