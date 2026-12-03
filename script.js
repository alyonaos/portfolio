(() => {
  'use strict';
  const data = window.PORTFOLIO || {};
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Keep previously shared section links useful after splitting the site into pages.
  if (!document.body.dataset.case && /(?:\/|\/index\.html)$/.test(window.location.pathname)) {
    const legacyLinks = {
      '#work': 'work.html', '#experience': 'work.html#experience',
      '#expertise': 'work.html#expertise', '#recommendations': 'work.html#recommendations',
      '#contact': 'contact.html'
    };
    if (legacyLinks[window.location.hash]) window.location.replace(legacyLinks[window.location.hash]);
  }

  const experienceList = document.getElementById('experience-list');
  if (experienceList) {
    experienceList.innerHTML = (data.experience || []).map((item) => `
      <article class="experience-item">
        <div class="experience-period">${escape(item.period)}</div>
        <div class="experience-content"><div class="experience-heading"><h3>${escape(item.company)}</h3>${item.context ? `<span class="experience-context">${escape(item.context)}</span>` : ''}</div><span class="experience-role">${escape(item.role)}</span><p>${escape(item.summary)}</p></div>
      </article>`).join('');
  }

  const expertiseList = document.getElementById('expertise-list');
  if (expertiseList) {
    const groups = [data.skills?.[0], data.skills?.[1], data.skills?.[3], data.skills?.[2], { title: 'Tools', items: data.tools || [], variant: 'tools' }, { title: 'Languages', items: data.languages || [] }].filter(Boolean);
    expertiseList.innerHTML = groups.map((group) => `<article class="expertise-group${group.variant === 'tools' ? ' expertise-tools-group' : ''}"><h3>${escape(group.title)}</h3><ul>${group.items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul></article>`).join('');
  }
  const email = data.person?.email || 'oskerkoa@gmail.com';
  document.getElementById('copy-email')?.addEventListener('click', async () => {
    const status = document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(email);
      if (status) status.textContent = 'Email address copied.';
    } catch {
      if (status) status.textContent = `Email address: ${email}`;
      return;
    }
    window.portfolioAnalytics?.sendEvent('contact_intent', { method: 'copy_email', placement: 'contact_page' });
  });

  const recommendations = data.recommendations || [];
  const recommendationList = document.getElementById('recommendation-list');
  if (recommendations.length && recommendationList) {
    const renderRecommendation = (item) => {
      const avatar = item.avatarKey
        ? `<span class="author-avatar" aria-hidden="true" style="background-image:url('assets/recommendation-avatars/${escape(item.avatarKey)}.png')"></span>`
        : `<span class="author-avatar" aria-hidden="true">${escape(item.name.split(/\s+/).map((word) => word[0]).slice(0, 2).join(''))}</span>`;
      const date = item.date ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${item.date}T00:00:00Z`)) : '';
      return `<article class="recommendation-card"><span class="quote-mark" aria-hidden="true">“</span><blockquote>${item.quote.split(/\n+/).filter(Boolean).map((paragraph) => `<p>${escape(paragraph)}</p>`).join('')}</blockquote><footer class="recommendation-author">${avatar}<span class="author-meta"><strong>${escape(item.name)}</strong><span class="author-relationship">${escape(item.relationship)}</span><small class="recommendation-current">${escape(item.currentRole)}</small>${date ? `<time datetime="${escape(item.date)}">${escape(date)}</time>` : ''}</span></footer></article>`;
    };
    recommendationList.innerHTML = `<div class="testimonial-cards">${recommendations.slice(0, 2).map(renderRecommendation).join('')}</div>${recommendations.length > 2 ? `<details class="recommendations-more"><summary class="button button-outline"><span class="more-label">See more recommendations</span><span class="more-count">(${recommendations.length - 2})</span><span class="more-icon" aria-hidden="true">+</span></summary><div class="testimonial-cards">${recommendations.slice(2).map(renderRecommendation).join('')}</div></details>` : ''}<a class="text-link recommendations-source-link" href="${escape(data.recommendationsUrl)}" target="_blank" rel="noopener noreferrer">View on LinkedIn <span aria-hidden="true">↗</span></a>`;
    const more = recommendationList.querySelector('.recommendations-more');
    more?.addEventListener('toggle', () => {
      more.querySelector('.more-label').textContent = more.open ? 'Show fewer recommendations' : 'See more recommendations';
    });
    if (more && window.location.hash === '#recommendations') more.open = true;
  }

  const menuToggle = document.querySelector('.menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');
  const setMenu = (open) => {
    if (!menuToggle || !mobileNav) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileNav.hidden = !open;
  };
  menuToggle?.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mobileNav?.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuToggle.focus();
    }
  });

  const pageContents = [...document.querySelectorAll('.page-contents')];
  const compactContents = window.matchMedia('(max-width: 600px)');
  const setContentsLayout = () => pageContents.forEach((menu) => { menu.open = !compactContents.matches; });
  setContentsLayout();
  compactContents.addEventListener('change', setContentsLayout);
  pageContents.forEach((menu) => {
    menu.addEventListener('click', (event) => {
      if (compactContents.matches && event.target.closest('a')) menu.open = false;
    });
  });
  document.addEventListener('click', (event) => {
    if (compactContents.matches) pageContents.forEach((menu) => { if (!menu.contains(event.target)) menu.open = false; });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && compactContents.matches) pageContents.forEach((menu) => {
      if (menu.open) { menu.open = false; menu.querySelector('summary')?.focus(); }
    });
  });
  const contentsTargets = [...document.querySelectorAll('.contents-links a')].map((link) => ({ link, section: document.getElementById(link.hash.slice(1)) })).filter(({ section }) => section);
  const isCaseStudy = document.body.classList.contains('case-study');
  const updateContentsPosition = () => {
    const headerHeight = document.querySelector('.site-header')?.getBoundingClientRect().height || 100;
    const readingLine = isCaseStudy ? Math.max(headerHeight + 55, window.innerHeight * 0.3) : headerHeight + 55;
    const current = contentsTargets.filter(({ section }) => section.getBoundingClientRect().top <= readingLine).at(-1);
    contentsTargets.forEach(({ link }) => {
      if (current?.link === link) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  let contentsFramePending = false;
  if (contentsTargets.length) {
    updateContentsPosition();
    window.addEventListener('scroll', () => {
      if (!contentsFramePending) {
        contentsFramePending = true;
        window.requestAnimationFrame(() => { contentsFramePending = false; updateContentsPosition(); });
      }
    }, { passive: true });
  }

  const clock = document.getElementById('warsaw-clock');
  const updateClock = () => {
    if (!clock) return;
    const now = new Date();
    const displayTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).format(now);
    const zone = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', timeZoneName: 'shortOffset' }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value.replace('GMT', 'UTC') || 'Europe/Warsaw';
    clock.textContent = `${displayTime} (${zone})`;
    clock.dateTime = now.toISOString();
    clock.setAttribute('aria-label', `Current local time in Warsaw: ${displayTime}, ${zone}`);
  };
  updateClock();
  window.setInterval(updateClock, 60_000);
  const year = document.getElementById('current-year');
  if (year) year.textContent = String(new Date().getFullYear());

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rotatingWord = document.getElementById('rotating-word');
  const attribution = document.getElementById('quote-attribution');
  const quoteCounter = document.getElementById('quote-counter');
  const pauseButton = document.getElementById('quote-pause');
  const excerpts = data.aboutQuotes || [];
  const renderQuoteText = (quote, length = quote.text.length) => {
    const visibleText = quote.text.slice(0, length);
    const ranges = (quote.highlights || []).map((phrase) => ({ start: quote.text.indexOf(phrase), end: quote.text.indexOf(phrase) + phrase.length })).filter((range) => range.start >= 0).sort((a, b) => a.start - b.start);
    let result = '';
    let position = 0;
    for (const range of ranges) {
      if (range.start >= visibleText.length) break;
      result += escape(visibleText.slice(position, range.start));
      result += `<span class="quote-highlight">${escape(visibleText.slice(range.start, Math.min(range.end, visibleText.length)))}</span>`;
      position = Math.min(range.end, visibleText.length);
    }
    return result + escape(visibleText.slice(position));
  };
  const accessibleQuotes = document.getElementById('quote-accessible');
  if (accessibleQuotes) accessibleQuotes.innerHTML = `<ul>${excerpts.map((quote) => `<li>${escape(quote.text)} — ${escape(quote.name)}, ${escape(quote.relationship)}</li>`).join('')}</ul>`;
  let quoteIndex = 0;
  let letterIndex = excerpts[0]?.text.length || 0;
  let deleting = false;
  let paused = false;
  let typingTimer;
  const canAnimate = () => rotatingWord && excerpts.length && !paused && !reducedMotion.matches && !document.hidden;
  const updateAttribution = () => {
    const quote = excerpts[quoteIndex];
    if (!quote) return;
    if (attribution) attribution.innerHTML = `<strong>${escape(quote.name)}</strong><span>${escape(quote.relationship)}</span>${quote.currentRole ? `<span>Now ${escape(quote.currentRole)}</span>` : ''}`;
    if (quoteCounter) quoteCounter.textContent = `${quoteIndex + 1} / ${excerpts.length}`;
  };
  const syncPauseButton = () => {
    document.querySelector('.about-quote')?.classList.toggle('is-paused', paused || reducedMotion.matches);
    if (!pauseButton) return;
    pauseButton.textContent = reducedMotion.matches ? 'Animation off' : paused ? 'Resume animation' : 'Pause animation';
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.disabled = reducedMotion.matches;
  };
  const type = () => {
    if (!canAnimate()) return;
    const text = excerpts[quoteIndex].text;
    if (!deleting && letterIndex === text.length) {
      deleting = true;
      typingTimer = window.setTimeout(type, 6500);
      return;
    }
    if (deleting && letterIndex === 0) {
      deleting = false;
      quoteIndex = (quoteIndex + 1) % excerpts.length;
      updateAttribution();
      typingTimer = window.setTimeout(type, 180);
      return;
    }
    letterIndex += deleting ? -1 : 1;
    rotatingWord.innerHTML = renderQuoteText(excerpts[quoteIndex], letterIndex);
    typingTimer = window.setTimeout(type, deleting ? 15 : 38);
  };
  const showQuote = (index, stop = false) => {
    if (!rotatingWord || !excerpts.length) return;
    window.clearTimeout(typingTimer);
    quoteIndex = (index + excerpts.length) % excerpts.length;
    deleting = false;
    letterIndex = excerpts[quoteIndex].text.length;
    rotatingWord.innerHTML = renderQuoteText(excerpts[quoteIndex]);
    if (stop) paused = true;
    updateAttribution();
    syncPauseButton();
    if (canAnimate()) typingTimer = window.setTimeout(type, 0);
  };
  pauseButton?.addEventListener('click', () => {
    paused = !paused;
    showQuote(quoteIndex);
  });
  document.getElementById('quote-next')?.addEventListener('click', () => showQuote(quoteIndex + 1, true));
  document.getElementById('quote-previous')?.addEventListener('click', () => showQuote(quoteIndex - 1, true));
  reducedMotion.addEventListener('change', () => showQuote(quoteIndex));
  document.addEventListener('visibilitychange', () => {
    window.clearTimeout(typingTimer);
    if (!document.hidden) showQuote(quoteIndex);
  });
  showQuote(0);

  const floatingTop = document.querySelector('.floating-top');
  const updateTopButton = () => {
    document.querySelector('.site-header')?.classList.toggle('is-scrolled', window.scrollY > 8);
    if (floatingTop) floatingTop.hidden = window.scrollY < 700;
  };
  window.addEventListener('scroll', updateTopButton, { passive: true });
  floatingTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' }));
  updateTopButton();
})();
