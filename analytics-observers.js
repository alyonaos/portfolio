(() => {
  'use strict';

  const allowed = () => window.portfolioAnalytics?.isAllowed() === true;
  const send = (name, params) => allowed()
    && window.portfolioAnalytics.sendEvent(name, params) === true;
  const allowedAtLoad = allowed();
  const initiallyVisible = document.visibilityState === 'visible';
  const initiallyPrerendered = Boolean(document.prerendering);
  const caseId = { 'ig-invest': 'ig-invest', 'personal-finance': 'qima' }[document.body.dataset.case];
  const chapterIds = {
    'ig-invest': ['provider-data', 'onboarding-decision', 'acquisition-offer', 'feedback-loop'],
    qima: ['available-balance', 'qima-learning', 'team-collaboration'],
  };
  const chapters = (chapterIds[caseId] || []).map((id) => document.getElementById(id))
    .filter((element) => element?.classList.contains('case-chapter'));
  const header = document.querySelector('.site-header');
  const interactionEvents = ['pointerdown', 'keydown', 'click', 'wheel', 'touchstart'];
  let running = false;
  let frame = 0;
  let detailTimer = 0;
  let detailSent = false;
  let activeChapter = null;
  let activeSince = 0;
  let resizeObserver;
  let lcpObserver;
  let lcpEntry;
  let lcpTimer = 0;
  let lcpAttempted = false;
  let firstHiddenTime = Infinity;

  const dominantChapter = () => {
    if (document.visibilityState !== 'visible') return null;
    const consentPanel = document.getElementById('analytics-consent');
    if (consentPanel && !consentPanel.hidden && consentPanel.getClientRects().length > 0) return null;
    const blockingUi = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')]
      .some((element) => element.getClientRects().length > 0);
    if (blockingUi || document.querySelector('.menu-toggle[aria-expanded="true"]')) return null;
    const top = Math.max(0, header?.getBoundingClientRect().bottom || 0);
    const bottom = window.innerHeight;
    const availableHeight = bottom - top;
    if (availableHeight <= 0) return null;
    let best = null;
    let bestArea = 0;
    chapters.forEach((chapter) => {
      const rect = chapter.getBoundingClientRect();
      const height = Math.max(0, Math.min(rect.bottom, bottom) - Math.max(rect.top, top));
      const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
      if (rect.height <= 0 || width <= 0 || height < Math.min(rect.height, availableHeight) * 0.4) return;
      const area = height * width;
      if (area > bestArea || (area === bestArea && chapter === activeChapter)) {
        best = chapter;
        bestArea = area;
      }
    });
    return best;
  };

  const finishChapter = (now, report = true) => {
    window.clearTimeout(detailTimer);
    detailTimer = 0;
    if (!activeChapter) return;
    const sectionId = activeChapter.id;
    const duration = Math.round(Math.max(0, now - activeSince));
    activeChapter = null;
    activeSince = 0;
    if (report && duration > 0) {
      send('case_section_time', { case_id: caseId, section_id: sectionId, duration_ms: duration });
    }
  };

  const refreshChapter = () => {
    frame = 0;
    if (!running || !allowed()) return;
    const chapter = dominantChapter();
    if (chapter === activeChapter) return;
    finishChapter(performance.now());
    if (!chapter) return;
    activeChapter = chapter;
    activeSince = performance.now();
    if (!detailSent && chapter === chapters[0]) {
      detailTimer = window.setTimeout(() => {
        detailTimer = 0;
        if (!running || !allowed()) return;
        refreshChapter();
        if (activeChapter === chapter && performance.now() - activeSince >= 1000) {
          detailSent = send('case_detail_reached', { case_id: caseId, section_id: chapter.id });
        }
      }, 1000);
    }
  };

  const scheduleChapter = () => {
    if (running && !frame && chapters.length) frame = window.requestAnimationFrame(refreshChapter);
  };

  const visibilityHistory = () => {
    try { return performance.getEntriesByType('visibility-state'); }
    catch { return []; }
  };

  const updateFirstHidden = () => {
    visibilityHistory().forEach((entry) => {
      if (entry.name === 'hidden') firstHiddenTime = Math.min(firstHiddenTime, entry.startTime);
    });
  };

  const receiveLcp = (entries) => {
    if (!running || !allowed()) return;
    updateFirstHidden();
    entries.forEach((entry) => {
      if (entry.startTime > 0 && entry.startTime < firstHiddenTime) lcpEntry = entry;
    });
  };

  const disconnectLcp = () => {
    window.clearTimeout(lcpTimer);
    lcpTimer = 0;
    lcpObserver?.disconnect();
    lcpObserver = undefined;
    interactionEvents.forEach((name) => window.removeEventListener(name, onLcpInteraction, true));
  };

  const finishLcp = () => {
    if (!lcpObserver) return;
    receiveLcp(lcpObserver.takeRecords());
    disconnectLcp();
    const entry = lcpEntry;
    lcpEntry = undefined;
    if (!entry?.element || entry.element.closest('#analytics-consent')) return;
    const milliseconds = Math.round(entry.startTime);
    send('page_lcp', {
      lcp_ms: milliseconds,
      lcp_rating: entry.startTime <= 2500 ? 'good' : entry.startTime <= 4000 ? 'needs_improvement' : 'poor',
    });
  };

  function onLcpInteraction() {
    if (lcpObserver && !lcpTimer) lcpTimer = window.setTimeout(finishLcp, 0);
  }

  const startLcp = () => {
    if (lcpAttempted) return;
    lcpAttempted = true;
    if (!window.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')) return;
    const navigation = performance.getEntriesByType('navigation')[0];
    if (initiallyPrerendered || document.prerendering || navigation?.activationStart > 0) return;
    const history = visibilityHistory();
    const initialState = history.find((entry) => entry.startTime === 0);
    if (initialState ? initialState.name !== 'visible' : !allowedAtLoad || !initiallyVisible) return;
    updateFirstHidden();
    try {
      lcpObserver = new PerformanceObserver((list) => receiveLcp(list.getEntries()));
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
      interactionEvents.forEach((name) => window.addEventListener(name, onLcpInteraction, { capture: true, passive: true }));
      if (document.visibilityState !== 'visible' || Number.isFinite(firstHiddenTime)) {
        lcpTimer = window.setTimeout(finishLcp, 0);
      }
    } catch { disconnectLcp(); }
  };

  const onVisibility = () => {
    if (document.visibilityState !== 'visible') {
      firstHiddenTime = Math.min(firstHiddenTime, performance.now());
      finishChapter(performance.now());
      finishLcp();
    } else scheduleChapter();
  };

  const onPageHide = () => {
    firstHiddenTime = Math.min(firstHiddenTime, performance.now());
    finishChapter(performance.now());
    finishLcp();
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const onPageShow = (event) => {
    if (event.persisted) disconnectLcp();
    scheduleChapter();
  };

  const start = () => {
    if (running || !allowed()) return;
    running = true;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    if (chapters.length) {
      window.addEventListener('scroll', scheduleChapter, { passive: true });
      window.addEventListener('resize', scheduleChapter, { passive: true });
      document.addEventListener('toggle', scheduleChapter, true);
      document.addEventListener('click', scheduleChapter, true);
      document.addEventListener('keydown', scheduleChapter, true);
      if ('ResizeObserver' in window) {
        resizeObserver = new ResizeObserver(scheduleChapter);
        [...chapters, header].filter(Boolean).forEach((element) => resizeObserver.observe(element));
      }
      scheduleChapter();
    }
    startLcp();
  };

  const stop = () => {
    if (!running) return;
    running = false;
    finishChapter(performance.now(), false);
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    disconnectLcp();
    lcpEntry = undefined;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('scroll', scheduleChapter);
    window.removeEventListener('resize', scheduleChapter);
    document.removeEventListener('toggle', scheduleChapter, true);
    document.removeEventListener('click', scheduleChapter, true);
    document.removeEventListener('keydown', scheduleChapter, true);
  };

  document.addEventListener('portfolio:analytics-consent', () => allowed() ? start() : stop());
  start();
})();
