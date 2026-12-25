// Use the same preference on the tree, gallery and source catalogue.
// A shared link may request a specific language even when storage is disabled.
(() => {
  const key = 'hafreager.lang';
  const url = new URL(location.href);
  const requested = url.searchParams.get('lang');
  const valid = lang => lang === 'en' || lang === 'nb';
  function saved() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function remember(lang) {
    try { localStorage.setItem(key, lang); } catch { /* private browsing */ }
  }
  if (valid(requested)) remember(requested);
  const root = document.documentElement;
  root.lang = valid(requested) ? requested : saved() === 'en' ? 'en' : 'nb';
  function translate() {
    const en = root.lang === 'en';
    for (const el of document.querySelectorAll('[data-en]')) {
      el.dataset.nb ??= el.textContent;
      el.textContent = en ? el.dataset.en : el.dataset.nb;
    }
    for (const attr of ['aria-label', 'title', 'placeholder', 'href', 'content']) {
      for (const el of document.querySelectorAll('[data-en-' + attr + ']')) {
        const nb = 'data-nb-' + attr;
        if (!el.hasAttribute(nb)) el.setAttribute(nb, el.getAttribute(attr));
        el.setAttribute(attr, el.getAttribute((en ? 'data-en-' : 'data-nb-') + attr));
      }
    }
    const button = document.getElementById('language');
    if (button) {
      button.lang = en ? 'nb' : 'en';
      button.title = en ? 'Vis på norsk' : 'View in English';
      button.setAttribute('aria-label', button.title);
      button.innerHTML = en ? '<span>Norsk</span><b>NO</b>' : '<span>English</span><b>EN</b>';
    }
  }
  function change(lang) {
    if (!valid(lang) || root.lang === lang) return;
    root.lang = lang;
    translate();
    window.dispatchEvent(new Event('family-language'));
  }
  document.addEventListener('DOMContentLoaded', () => {
    translate();
    document.getElementById('language')?.addEventListener('click', () => {
      const lang = root.lang === 'en' ? 'nb' : 'en';
      remember(lang);
      const current = new URL(location.href);
      if (current.searchParams.has('lang') || saved() !== lang) {
        current.searchParams.set('lang',lang);
        if (current.protocol !== 'file:') history.replaceState(history.state, '', current);
      }
      change(lang);
    });
  });
  window.addEventListener('pageshow', e => { if (e.persisted) change(saved()); });
  window.addEventListener('storage', e => { if (e.key === key) change(e.newValue); });
})();
