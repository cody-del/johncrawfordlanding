// Policy pages: send "Get Free Quote" back to the campaign page the visitor came from,
// so the lead is credited to the right landing page, and keep the footer year current.
(() => {
  const KEY = 'jc-landing-page';
  const isLanding = path => /^\/lp\/[a-z0-9-]+\/$/.test(path);
  let landing = null;
  try {
    const ref = document.referrer ? new URL(document.referrer) : null;
    if (ref && ref.origin === location.origin && isLanding(ref.pathname)) {
      landing = ref.pathname;
      sessionStorage.setItem(KEY, landing);
    } else {
      const saved = sessionStorage.getItem(KEY);
      if (saved && isLanding(saved)) landing = saved;
    }
  } catch (error) {
    landing = null;
  }
  if (landing) {
    document.querySelectorAll('a[data-quote-link]').forEach(link => {
      link.href = `${landing}#contact`;
    });
  }
  document.querySelectorAll('[data-year]').forEach(year => {
    year.textContent = new Date().getFullYear();
  });
})();

// Your Privacy Choices (privacy page): opt out of ad sharing on these landing pages. The choice is a
// first-party cookie the <head> script on the landing pages reads (jc_ad_optout=1): Google Consent Mode
// denies ad storage, ad user data and ad personalization, the Meta Pixel does not load, and no email goes
// to Google Ads. A browser Global Privacy Control signal counts as an opt-out on its own.
(() => {
  const box = document.querySelector('[data-privacy-choices]');
  const status = document.querySelector('[data-privacy-status]');
  if (!box || !status) return;
  const COOKIE = 'jc_ad_optout';
  const gpc = navigator.globalPrivacyControl === true;
  const optedOut = () => new RegExp('(?:^|;\\s*)' + COOKIE + '=1').test(document.cookie);
  const render = () => {
    if (gpc) status.textContent = 'Your browser sends a Global Privacy Control signal, so you are opted out of ad sharing on these pages.';
    else status.textContent = optedOut() ? 'You are opted out of ad sharing on these pages on this browser.' : 'Ad sharing is on. Choose "Opt out of ad sharing" to turn it off.';
  };
  box.addEventListener('click', event => {
    const button = event.target.closest('[data-ad-optout]');
    if (!button) return;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    if (button.dataset.adOptout === 'on') document.cookie = `${COOKIE}=1; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`;
    else document.cookie = `${COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
    render();
  });
  render();
})();
