(() => {
  'use strict';

  const initialise = () => {
    const menu = document.querySelector('.page-contents');
    const header = document.querySelector('.site-header');
    const headerInner = header?.querySelector('.header-inner');
    const primaryNav = header?.querySelector('.desktop-nav');
    if (!header || !headerInner || !primaryNav || header.dataset.sectionNavigation === 'ready') return;

    header.dataset.sectionNavigation = 'ready';
    if (menu) menu.dataset.sectionNavigation = 'ready';
    const root = document.documentElement;
    const desktop = window.matchMedia('(min-width: 601px)');
    const activePage = primaryNav.querySelector('[aria-current="page"]');
    const productLabel = menu?.dataset.pageLabel;
    const pageLabel = productLabel || activePage?.textContent.trim()
      || (document.body.classList.contains('work-page') ? 'Work' : 'About');
    const links = menu?.querySelector('.contents-links');
    const summary = menu?.querySelector('summary');
    const originalLabel = links?.getAttribute('aria-label');
    const originalSummaryLabel = summary?.getAttribute('aria-label');
    const originalSummaryNodes = summary ? [...summary.childNodes] : [];
    const originalPosition = menu ? document.createComment('Page contents: mobile position') : null;
    if (originalPosition) menu.before(originalPosition);

    let sectionBar;
    let sectionBarInner;
    let currentLabel;
    let caret;
    if (menu) {
      sectionBar = document.createElement('div');
      sectionBar.className = 'section-navigation-bar';
      sectionBar.hidden = true;
      sectionBarInner = document.createElement('div');
      sectionBarInner.className = 'section-navigation-inner';
      sectionBar.append(sectionBarInner);
      headerInner.append(sectionBar);
      currentLabel = document.createElement('span');
      currentLabel.className = 'section-current-label';
      caret = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      caret.setAttribute('class', 'section-dropdown-caret');
      caret.setAttribute('viewBox', '0 0 12 12');
      caret.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M3 4.5 6 7.5 9 4.5');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.4');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      caret.append(path);
    }

    const updateSummary = () => {
      if (!desktop.matches || !summary || !links || !currentLabel) return;
      const selected = links.querySelector('a[aria-current]') || links.querySelector('a');
      const label = selected?.textContent.trim() || 'Page sections';
      const visibleLabel = productLabel ? `${productLabel} - ${label}` : label;
      currentLabel.textContent = visibleLabel;
      summary.setAttribute('aria-label', productLabel
        ? `${visibleLabel}, page sections`
        : `${pageLabel} page sections. Current section: ${label}`);
    };
    const closeContents = (returnFocus = false) => {
      if (!menu || !desktop.matches || !menu.open) return;
      menu.open = false;
      if (returnFocus) summary?.focus({ preventScroll: true });
    };

    let frame = 0;
    let measuredHeight = -1;
    const refreshPosition = () => {
      frame = 0;
      const height = Math.ceil(header.getBoundingClientRect().height);
      if (desktop.matches) {
        root.style.setProperty('--section-navigation-offset', `${height + 24}px`);
        if (sectionBar) {
          const innerBounds = headerInner.getBoundingClientRect();
          const navBounds = primaryNav.getBoundingClientRect();
          sectionBar.style.setProperty('--section-navigation-right', `${Math.max(0, innerBounds.right - navBounds.right)}px`);
        }
      } else root.style.removeProperty('--section-navigation-offset');
      measuredHeight = height;
      // script.js owns aria-current and already measures the whole header.
      window.dispatchEvent(new Event('scroll'));
      updateSummary();
    };
    const schedulePosition = () => {
      if (!frame) frame = window.requestAnimationFrame(refreshPosition);
    };
    const setLayout = () => {
      if (desktop.matches) {
        if (menu) {
          sectionBarInner.append(menu);
          summary?.replaceChildren(currentLabel, caret);
          menu.open = false;
          sectionBar.hidden = false;
        }
        const menuToggle = header.querySelector('.menu-toggle');
        if (menuToggle?.getAttribute('aria-expanded') === 'true') menuToggle.click();
        links?.setAttribute('aria-label', `${pageLabel} page sections`);
      } else if (menu && originalPosition) {
        originalPosition.parentNode.insertBefore(menu, originalPosition.nextSibling);
        summary?.replaceChildren(...originalSummaryNodes);
        if (originalSummaryLabel !== null) summary?.setAttribute('aria-label', originalSummaryLabel);
        else summary?.removeAttribute('aria-label');
        menu.open = false;
        sectionBar.hidden = true;
        if (links && originalLabel !== null) links.setAttribute('aria-label', originalLabel);
        else links?.removeAttribute('aria-label');
      }
      header.classList.toggle('has-section-navigation', desktop.matches && Boolean(menu));
      root.classList.toggle('has-desktop-section-navigation', desktop.matches);
      schedulePosition();
    };

    if (links) {
      // The existing scroll handler is the single owner of section selection.
      new MutationObserver(updateSummary).observe(links, {
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-current'],
      });
      links.addEventListener('click', (event) => {
        if (event.target.closest('a')) closeContents(true);
      });
      document.addEventListener('click', (event) => {
        if (desktop.matches && !menu.contains(event.target)) {
          closeContents(menu.contains(document.activeElement));
        }
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && desktop.matches && menu.open) {
          event.preventDefault();
          closeContents(true);
        }
      });
      menu.addEventListener('focusout', () => {
        window.requestAnimationFrame(() => {
          if (!menu.contains(document.activeElement)) closeContents();
        });
      });
    }

    desktop.addEventListener('change', setLayout);
    window.addEventListener('resize', schedulePosition, { passive: true });
    window.addEventListener('hashchange', schedulePosition);
    document.fonts?.ready.then(schedulePosition);
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        if (Math.ceil(header.getBoundingClientRect().height) !== measuredHeight) schedulePosition();
      }).observe(header);
    }

    // Align direct fragments after content renders and the header layout settles.
    const initialHash = window.location.hash;
    let userInteracted = false;
    const recordInteraction = () => { userInteracted = true; };
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((eventName) => {
      window.addEventListener(eventName, recordInteraction, { once: true, passive: true });
    });
    const alignInitialFragment = () => {
      schedulePosition();
      if (!initialHash || userInteracted || window.location.hash !== initialHash) return;
      let target;
      try { target = document.getElementById(decodeURIComponent(initialHash.slice(1))); }
      catch { return; }
      if (!target) return;
      window.requestAnimationFrame(() => {
        if (userInteracted) return;
        const offset = Math.ceil(header.getBoundingClientRect().height) + 24;
        const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
        const previousBehaviour = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo({ top, behavior: 'auto' });
        root.style.scrollBehavior = previousBehaviour;
      });
    };

    setLayout();
    if (document.readyState === 'complete') alignInitialFragment();
    else window.addEventListener('load', alignInitialFragment, { once: true });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
})();
