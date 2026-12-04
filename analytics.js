(() => {
  'use strict';

  const MEASUREMENT_ID = 'G-N0PFK4QHT6';
  const HOST = 'alyonaos.github.io';
  const BASE_PATH = '/portfolio/';
  const CONSENT_KEY = 'portfolio.analytics.consent.v1';
  if (window.portfolioAnalytics) return;

  const PAGES = {
    'index.html': { id: 'home', title: 'Alyona Oskerko — Product Manager', path: BASE_PATH },
    'work.html': { id: 'work', title: 'Work — Alyona Oskerko', path: `${BASE_PATH}work.html` },
    'ig-invest.html': { id: 'ig-invest', title: 'IG Invest — Alyona Oskerko', path: `${BASE_PATH}ig-invest.html` },
    'qima.html': { id: 'qima', title: 'Qima — Alyona Oskerko', path: `${BASE_PATH}qima.html` },
    'contact.html': { id: 'contact', title: 'Contact — Alyona Oskerko', path: `${BASE_PATH}contact.html` }
  };
  const SECTIONS = {
    home: ['home', 'about', 'off-the-clock', 'kind-words'],
    work: ['projects', 'experience', 'expertise', 'what-i-bring', 'recommendations'],
    'ig-invest': ['ig-overview', 'case-screens', 'provider-data', 'onboarding-decision', 'acquisition-offer', 'feedback-loop', 'ai-example-title'],
    qima: ['qima-overview', 'case-screens', 'available-balance', 'qima-learning', 'team-collaboration'],
    contact: ['contact']
  };
  const CASE_SECTIONS = {
    'ig-invest': ['provider-data', 'onboarding-decision', 'acquisition-offer', 'feedback-loop'],
    qima: ['available-balance', 'qima-learning', 'team-collaboration']
  };
  const PLACEMENTS = new Set(['home_hero', 'about_card', 'contact_page', 'site_header', 'site_footer', 'work_experience', 'recommendations', 'section_menu', 'main_navigation', 'mobile_navigation', 'page_next', 'project_card', 'body']);
  const UTM_VALUES = {
    utm_source: new Set(['cv', 'linkedin', 'outreach', 'email', 'application', 'referral', 'github', 'recruiter']),
    utm_medium: new Set(['referral', 'email', 'organic_social', 'social', 'document', 'pdf', 'dm', 'messaging']),
    utm_campaign: new Set(['job_search', 'portfolio', 'fintech_pm', 'job_search_2026', 'job_search_2026_q4']),
    utm_content: new Set(['profile', 'featured', 'dm', 'home', 'ig_invest', 'qima', 'cv_link', 'email_link', 'application_link', 'ig_case', 'qima_case'])
  };
  const REFERRER_HOSTS = new Set(['linkedin.com', 'www.linkedin.com', 'google.com', 'www.google.com', 'bing.com', 'www.bing.com', 'duckduckgo.com', 'github.com', 'indeed.com', 'www.indeed.com']);
  const deniedConsent = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  const grantedConsent = { ...deniedConsent, analytics_storage: 'granted' };
  const idIsValid = /^G-[A-Z0-9]{6,15}$/.test(MEASUREMENT_ID);

  function resolvePage(path, base = BASE_PATH) {
    if (!path.startsWith(base)) return null;
    const name = path.slice(base.length) || 'index.html';
    return Object.prototype.hasOwnProperty.call(PAGES, name) ? PAGES[name] : null;
  }
  const page = resolvePage(window.location.pathname);
  const liveAnalytics = idIsValid && window.location.origin === `https://${HOST}`;
  if (!page || !liveAnalytics) {
    window.portfolioAnalytics = Object.freeze({ isAllowed: () => false, sendEvent: () => false, openSettings: () => {} });
    return;
  }
  let choice = null;
  let active = false;
  let tagReady = false;
  let configured = false;
  let pageViewed = false;
  let loader = null;
  let tagElement = null;
  let generation = 0;
  let pending = [];
  let panel;
  let privacyDialog;
  let privacyTitle;
  let privacyClose;
  let privacyOpener;

  function parseChoice(raw) {
    try {
      const value = JSON.parse(raw);
      return value?.version === 1 && ['granted', 'denied'].includes(value.choice) ? value.choice : null;
    } catch { return null; }
  }
  function storedChoice() {
    try { return parseChoice(window.localStorage.getItem(CONSENT_KEY)); } catch { return null; }
  }
  function saveChoice(value) {
    try { window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: 1, choice: value })); } catch { }
  }
  function isAllowed() { return active && choice === 'granted'; }
  function notify() {
    document.dispatchEvent(new CustomEvent('portfolio:analytics-consent', { detail: { allowed: isAllowed() } }));
  }
  function viewportBand() {
    const width = document.documentElement.clientWidth || window.innerWidth;
    if (width <= 600) return 'up_to_600';
    if (width <= 850) return '601_to_850';
    return '851_plus';
  }
  function commonParams() {
    return { page_id: page.id, page_path: page.path, page_location: `https://${HOST}${page.path}`, page_title: page.title, page_referrer: safeReferrer(), viewport_band: viewportBand() };
  }
  function safeReferrer() {
    try {
      const ref = new URL(document.referrer);
      if (!['https:', 'http:'].includes(ref.protocol)) return '';
      if (ref.hostname === HOST) {
        const from = resolvePage(ref.pathname);
        return from ? `https://${HOST}${from.path}` : '';
      }
      return REFERRER_HOSTS.has(ref.hostname) ? ref.origin + '/' : '';
    } catch { return ''; }
  }
  function landingCampaign() {
    const query = new URLSearchParams(window.location.search);
    const values = {};
    for (const [key, allowed] of Object.entries(UTM_VALUES)) {
      const all = query.getAll(key);
      if (all.length === 1 && allowed.has(all[0])) values[key] = all[0];
    }
    if (!values.utm_source || !values.utm_medium || !values.utm_campaign) return {};
    return { campaign_source: values.utm_source, campaign_medium: values.utm_medium, campaign_name: values.utm_campaign, ...(values.utm_content ? { campaign_content: values.utm_content } : {}) };
  }
  function gtag() { window.dataLayer.push(arguments); }
  function ensureTagQueue() {
    window.dataLayer = window.dataLayer || [];
    window.gtag = gtag;
  }
  function clearAnalyticsCookies() {
    let cookie = '';
    try { cookie = document.cookie; } catch { return; }
    const names = cookie.split(';').map((part) => part.trim().split('=')[0]).filter((name) => /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$)|_gac_|_gcl_)/.test(name));
    for (const name of names) {
      for (const path of ['/', '/portfolio', BASE_PATH]) {
        for (const domain of ['', HOST, `.${HOST}`]) {
          const suffix = domain ? `; domain=${domain}` : '';
          try { document.cookie = `${name}=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}${suffix}; SameSite=Lax; Secure`; } catch { }
        }
      }
    }
  }
  function flushEvents() {
    if (!isAllowed() || !tagReady) return;
    gtag('consent', 'update', grantedConsent);
    gtag('set', 'viewport_band', viewportBand());
    if (!pageViewed) {
      gtag('event', 'page_view', { ...commonParams(), send_to: MEASUREMENT_ID });
      pageViewed = true;
    }
    const events = pending;
    pending = [];
    for (const item of events) {
      if (!isAllowed()) break;
      gtag('event', item.name, { ...commonParams(), ...item.params, send_to: MEASUREMENT_ID });
    }
  }
  function start() {
    if (choice !== 'granted' || active) return;
    active = true;
    window[`ga-disable-${MEASUREMENT_ID}`] = false;
    if (tagReady) flushEvents();
    else {
      ensureTagQueue();
      gtag('consent', 'default', deniedConsent);
      gtag('set', 'allow_google_signals', false);
      gtag('set', 'allow_ad_personalization_signals', false);
      gtag('set', 'ads_data_redaction', true);
      gtag('set', 'url_passthrough', false);
      const campaign = landingCampaign();
      gtag('set', { ...commonParams(), ...campaign, send_page_view: false });
      gtag('consent', 'update', grantedConsent);
      gtag('js', new Date());
      if (!configured) {
        gtag('config', MEASUREMENT_ID, {
          ...commonParams(), ...campaign, send_page_view: false,
          allow_google_signals: false, allow_ad_personalization_signals: false,
          cookie_domain: 'none', cookie_path: BASE_PATH, cookie_flags: 'SameSite=Lax;Secure'
        });
        configured = true;
      }
      const current = ++generation;
      const script = document.createElement('script');
      script.id = 'portfolio-google-analytics';
      script.async = true;
      script.referrerPolicy = 'origin';
      script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
      script.onload = () => {
        if (current !== generation || !isAllowed()) return;
        tagReady = true;
        loader = null;
        flushEvents();
      };
      script.onerror = () => {
        if (current !== generation) return;
        loader = null;
        script.remove();
        tagElement = null;
        pending = [];
        active = false;
        window[`ga-disable-${MEASUREMENT_ID}`] = true;
        notify();
      };
      loader = script;
      tagElement = script;
      document.head.appendChild(script);
    }
    notify();
  }
  function stop() {
    window[`ga-disable-${MEASUREMENT_ID}`] = true;
    active = false;
    ++generation;
    pending = [];
    if (loader) { loader.onload = null; loader.onerror = null; loader.remove(); loader = null; }
    if (tagElement) { tagElement.remove(); tagElement = null; }
    clearAnalyticsCookies();
    notify();
  }
  function cleanEvent(name, input) {
    const p = input && typeof input === 'object' ? input : {};
    const placement = PLACEMENTS.has(p.placement) ? p.placement : 'body';
    if (name === 'contact_intent' && ['email', 'cv_request', 'copy_email'].includes(p.method)) return { method: p.method, placement };
    if (name === 'linkedin_profile_click') return { placement };
    if (name === 'navigation_click') {
      if (p.destination === 'linkedin_recommendations') return { destination: 'linkedin_recommendations', placement };
      if (p.destination === 'case_image' && ['ig_overview', 'qima_home', 'qima_onboarding'].includes(p.image_id)) return { destination: 'case_image', image_id: p.image_id, placement };
      const target = Object.values(PAGES).find((item) => item.path === p.target_path);
      if (!target || target.id !== p.destination) return null;
      if (p.section_id && !SECTIONS[target.id].includes(p.section_id)) return null;
      return { destination: target.id, target_path: target.path, placement, ...(p.section_id ? { section_id: p.section_id } : {}) };
    }
    if (['case_detail_reached', 'case_section_time'].includes(name)) {
      if (p.case_id !== page?.id || !CASE_SECTIONS[p.case_id]?.includes(p.section_id)) return null;
      if (name === 'case_detail_reached') return { case_id: p.case_id, section_id: p.section_id };
      if (!Number.isFinite(p.duration_ms) || p.duration_ms <= 0) return null;
      return { case_id: p.case_id, section_id: p.section_id, duration_ms: Math.min(Math.round(p.duration_ms), 3600000) };
    }
    if (name === 'page_lcp' && Number.isFinite(p.lcp_ms) && p.lcp_ms > 0 && p.lcp_ms <= 600000 && ['good', 'needs_improvement', 'poor'].includes(p.lcp_rating)) return { lcp_ms: Math.round(p.lcp_ms), lcp_rating: p.lcp_rating };
    return null;
  }
  function sendEvent(name, params) {
    if (!isAllowed()) return false;
    const safe = cleanEvent(name, params);
    if (!safe) return false;
    if (!tagReady) {
      if (pending.length >= 50) return false;
      pending.push({ name, params: safe });
    } else gtag('event', name, { ...commonParams(), ...safe, send_to: MEASUREMENT_ID });
    return true;
  }
  function placementFor(link) {
    if (link.closest('.experience-cv-cta')) return 'work_experience';
    if (link.closest('.page-contents, .section-navigation-bar')) return 'section_menu';
    if (link.closest('.mobile-nav, .mobile-priority')) return 'mobile_navigation';
    if (link.closest('.desktop-nav')) return 'main_navigation';
    if (link.closest('.site-header')) return 'site_header';
    if (link.closest('.hero')) return 'home_hero';
    if (link.closest('.about-card')) return 'about_card';
    if (link.closest('.page-contact, .contact-section')) return 'contact_page';
    if (link.closest('#recommendations, .recommendation-source')) return 'recommendations';
    if (link.closest('.site-footer')) return 'site_footer';
    if (link.closest('.page-next')) return 'page_next';
    if (link.closest('.work-card')) return 'project_card';
    return 'body';
  }
  function trackLink(event) {
    if (!isAllowed() || (event.button !== undefined && event.button !== 0)) return;
    const link = event.target?.closest?.('a[href]');
    if (!link || link.closest('#analytics-consent, #analytics-privacy')) return;
    let url;
    try { url = new URL(link.href, window.location.href); } catch { return; }
    const placement = placementFor(link);
    if (url.protocol === 'mailto:') {
      sendEvent('contact_intent', { method: link.matches('.experience-cv-cta') ? 'cv_request' : 'email', placement });
      return;
    }
    if (url.protocol === 'https:' && ['www.linkedin.com', 'linkedin.com'].includes(url.hostname) && /^\/in\/alyona-oskerko\/?$/.test(url.pathname)) {
      sendEvent('linkedin_profile_click', { placement });
      return;
    }
    if (url.protocol === 'https:' && ['www.linkedin.com', 'linkedin.com'].includes(url.hostname) && /^\/in\/alyona-oskerko\/details\/recommendations\/?$/.test(url.pathname)) {
      sendEvent('navigation_click', { destination: 'linkedin_recommendations', placement });
      return;
    }
    if (url.origin !== window.location.origin) return;
    const images = { [`${BASE_PATH}assets/ig-invest-overview.png`]: 'ig_overview', [`${BASE_PATH}assets/qima-home.png`]: 'qima_home', [`${BASE_PATH}assets/qima-onboarding.png`]: 'qima_onboarding' };
    if (images[url.pathname]) {
      sendEvent('navigation_click', { destination: 'case_image', image_id: images[url.pathname], placement });
      return;
    }
    const target = resolvePage(url.pathname);
    if (!target) return;
    let section = '';
    try { section = decodeURIComponent(url.hash.slice(1)); } catch { return; }
    if (section && (!SECTIONS[target.id].includes(section) || (target.id === page.id && !document.getElementById(section)))) return;
    if (target.id === page.id && !section) return;
    sendEvent('navigation_click', { destination: target.id, target_path: target.path, placement, ...(section ? { section_id: section } : {}) });
  }
  function updateConsentUI() {
    if (!panel) return;
    panel.hidden = choice !== null || privacyDialog.open;
    privacyClose.hidden = choice !== 'granted';
  }

  function openPrivacy(opener) {
    if (!privacyDialog || privacyDialog.open) return;
    privacyOpener = opener;
    privacyDialog.showModal();
    updateConsentUI();
    privacyTitle.focus();
  }

  function focusPage() {
    const main = document.getElementById('main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
  }

  function choose(value) {
    const source = privacyDialog.open ? privacyOpener : document.activeElement;
    const fromBanner = panel.contains(source);
    choice = value;
    if (value !== 'granted') stop();
    saveChoice(value);
    updateConsentUI();
    if (privacyDialog.open) privacyDialog.close();
    if (fromBanner) focusPage();
    if (value === 'granted') start();
  }

  function createConsentUI() {
    panel = document.createElement('section');
    panel.id = 'analytics-consent';
    panel.className = 'analytics-consent';
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-labelledby', 'analytics-consent-title');
    panel.innerHTML = `
      <div class="analytics-consent-inner">
        <div class="analytics-consent-copy">
          <h2 id="analytics-consent-title">Analytics cookies</h2>
          <p>This site uses optional analytics cookies to understand how visitors use the site and improve it.</p>
        </div>
        <div class="analytics-consent-actions">
          <button id="analytics-allow" class="analytics-consent-choice" type="button" data-analytics-choice="granted">Accept</button>
          <button id="analytics-decline" class="analytics-consent-choice" type="button" data-analytics-choice="denied">Decline</button>
          <button class="analytics-privacy-link" type="button" aria-haspopup="dialog" aria-controls="analytics-privacy">Privacy</button>
        </div>
      </div>`;

    privacyDialog = document.createElement('dialog');
    privacyDialog.id = 'analytics-privacy';
    privacyDialog.className = 'analytics-privacy-dialog';
    privacyDialog.setAttribute('aria-labelledby', 'analytics-privacy-title');
    privacyDialog.innerHTML = `
      <div class="analytics-privacy-heading">
        <h2 id="analytics-privacy-title" tabindex="-1">Privacy &amp; cookies</h2>
        <button class="analytics-privacy-close" type="button" hidden>Close</button>
      </div>
      <div class="analytics-privacy-copy">
        <p>Alyona Oskerko uses Google Analytics on this portfolio with your consent to understand how visitors use the site and where it can be improved.</p>
        <p>Google Analytics uses cookies to distinguish browsers and sessions. Google receives page views, clicks, time spent, load speed, referral and device data, and uses IP addresses to estimate location. See <a href="https://policies.google.com/technologies/partner-sites?hl=en">how Google processes this data</a> and its <a href="https://policies.google.com/privacy/frameworks?hl=en">international transfer safeguards</a>.</p>
        <p>GA4 cookies expire after two years by default. This property keeps event-level data for two months and user-level data for 14 months from the last recorded activity. Select <strong>Decline</strong> here at any time to withdraw consent.</p>
        <p>To exercise your privacy rights, including access, correction, deletion, restriction or portability where applicable, contact <a href="mailto:oskerkoa@gmail.com">oskerkoa@gmail.com</a>. Finding a record may require your Analytics client ID. You can also complain to your data protection authority, such as <a href="https://uodo.gov.pl/en/681/1404">Poland’s UODO</a>.</p>
      </div>
      <div class="analytics-dialog-actions">
        <button class="analytics-consent-choice" type="button" data-analytics-choice="granted">Accept</button>
        <button class="analytics-consent-choice" type="button" data-analytics-choice="denied">Decline</button>
      </div>`;
    document.body.append(panel, privacyDialog);
    privacyTitle = privacyDialog.querySelector('h2');
    privacyClose = privacyDialog.querySelector('.analytics-privacy-close');

    const footerPrivacy = document.createElement('button');
    footerPrivacy.className = 'analytics-privacy-footer';
    footerPrivacy.type = 'button';
    footerPrivacy.textContent = 'Privacy';
    footerPrivacy.setAttribute('aria-haspopup', 'dialog');
    footerPrivacy.setAttribute('aria-controls', privacyDialog.id);
    const separator = document.createElement('span');
    separator.className = 'analytics-privacy-separator';
    separator.textContent = '·';
    separator.setAttribute('aria-hidden', 'true');
    document.querySelector('.site-footer > span')?.append(separator, footerPrivacy);

    for (const opener of [panel.querySelector('.analytics-privacy-link'), footerPrivacy]) {
      opener.addEventListener('click', () => openPrivacy(opener));
    }
    for (const button of document.querySelectorAll('[data-analytics-choice]')) {
      button.addEventListener('click', () => choose(button.dataset.analyticsChoice));
    }
    privacyClose.addEventListener('click', () => privacyDialog.close());
    privacyDialog.addEventListener('click', (event) => {
      if (event.target !== privacyDialog) return;
      const { left, right, top, bottom } = privacyDialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
        privacyDialog.close();
      }
    });
    privacyDialog.addEventListener('close', () => {
      updateConsentUI();
      if (privacyOpener?.getClientRects().length) privacyOpener.focus({ preventScroll: true });
      privacyOpener = null;
    });
    updateConsentUI();
  }

  window.portfolioAnalytics = Object.freeze({ isAllowed, sendEvent, openSettings: () => openPrivacy(document.activeElement) });
  if (liveAnalytics) window[`ga-disable-${MEASUREMENT_ID}`] = true;
  choice = storedChoice();
  if (liveAnalytics && choice === 'denied') clearAnalyticsCookies();
  function init() {
    createConsentUI();
    document.addEventListener('click', trackLink);
    window.addEventListener('resize', () => { if (isAllowed() && tagReady) gtag('set', 'viewport_band', viewportBand()); }, { passive: true });
    window.addEventListener('storage', (event) => {
      if (event.key !== CONSENT_KEY && event.key !== null) return;
      const next = storedChoice();
      if (next === choice) return;
      stop();
      choice = next;
      if (choice === 'granted') start();
      updateConsentUI();
    });
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      const next = storedChoice();
      if (next !== choice) { stop(); choice = next; }
      if (choice === 'granted') start();
      updateConsentUI();
    });
    if (choice === 'granted') start();
    else notify();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
