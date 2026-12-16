window.RakshaApi = (() => {
  const TOKEN_KEY = 'raksha_auth_token';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function inr(num) {
    const n = Number(num) || 0;
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }

  function toast(message, type = 'info') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast-item ${type === 'error' ? 'err' : type === 'ok' ? 'ok' : ''}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});
    const token = getToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const resp = await fetch(url, {
      ...options,
      headers,
      credentials: 'include'
    });

    const contentType = resp.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
    if (!resp.ok) {
      const msg = (data && data.error) || `Request failed (${resp.status})`;
      throw new Error(msg);
    }
    return data;
  }

  return {
    getToken,
    setToken,
    esc,
    inr,
    toast,
    request,
    get: (url) => request(url),
    post: (url, body) => request(url, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body || {})
    }),
    put: (url, body) => request(url, {
      method: 'PUT',
      body: JSON.stringify(body || {})
    }),
    patch: (url, body) => request(url, {
      method: 'PATCH',
      body: JSON.stringify(body || {})
    })
  };
})();
