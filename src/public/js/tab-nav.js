/*
  Progressive navigation for network section tabs and the main drawer. Normal
  links remain the fallback; when JavaScript is available the target page is
  fetched and only the relevant content is replaced.
*/
(function () {
  'use strict';

  var main = document.getElementById('main-content');
  if (!main) return;

  var drawer = document.getElementById('app-drawer');
  var activeRequest = null;
  var navigationId = 0;
  var dynamicScripts = [];

  function tabLinks() {
    return Array.prototype.slice.call(main.querySelectorAll('.md-tabs a'));
  }

  function activeIndex() {
    var active = main.querySelector('.md-tab.is-active');
    return active ? tabLinks().indexOf(active) : -1;
  }

  function drawerLinks() {
    return drawer
      ? Array.prototype.slice.call(drawer.querySelectorAll('a.md-nav-item'))
      : [];
  }

  function activeNavIndex() {
    var active = drawer ? drawer.querySelector('.md-nav-item.is-active') : null;
    return active ? drawerLinks().indexOf(active) : -1;
  }

  function currentUrl() {
    return window.location.pathname + window.location.search + window.location.hash;
  }

  function syncReturnTo() {
    document.querySelectorAll('input[name="returnTo"]').forEach(function (input) {
      input.value = currentUrl();
    });
  }

  function setLoading(loading) {
    if (loading) {
      main.classList.add('is-navigating');
      main.setAttribute('aria-busy', 'true');
    } else {
      main.classList.remove('is-navigating');
      main.removeAttribute('aria-busy');
    }
  }

  function announce(title) {
    var announcer = document.getElementById('page-announcer');
    if (announcer) announcer.textContent = title || '';
  }

  function removeDynamicScripts() {
    dynamicScripts.forEach(function (script) {
      if (script.parentNode) script.parentNode.removeChild(script);
    });
    dynamicScripts = [];
  }

  function loadScript(src) {
    return new Promise(function (resolve) {
      var script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.dynamicPageScript = 'true';
      script.onload = resolve;
      script.onerror = resolve;
      document.body.appendChild(script);
      dynamicScripts.push(script);
    });
  }

  function loadScripts(doc, baseUrl, id) {
    var scripts = Array.prototype.slice.call(doc.body.querySelectorAll('script[src]'));
    return scripts.reduce(function (chain, item) {
      return chain.then(function () {
        if (id !== navigationId) return;
        return loadScript(new URL(item.getAttribute('src'), baseUrl).href);
      });
    }, Promise.resolve());
  }

  function syncDrawer(doc) {
    if (!drawer) return;

    var nextActive = doc.querySelector('#app-drawer .md-nav-item.is-active');
    var nextHref = nextActive ? nextActive.getAttribute('href') : null;

    drawerLinks().forEach(function (link) {
      var active = !!nextHref && link.getAttribute('href') === nextHref;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function syncTabs(doc) {
    var nextActive = doc.querySelector('.md-tabs .md-tab.is-active');
    var nextHref = nextActive ? nextActive.getAttribute('href') : null;

    tabLinks().forEach(function (link) {
      var active = !!nextHref && link.getAttribute('href') === nextHref;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function loadDocument(url, signal) {
    return fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'text/html' },
      signal: signal,
    }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);

      var finalUrl = new URL(response.url, window.location.href);
      var requestedUrl = new URL(url, window.location.href);
      if (finalUrl.pathname !== requestedUrl.pathname) {
        throw new Error('Unexpected redirect');
      }

      return response.text();
    }).then(function (html) {
      return new DOMParser().parseFromString(html, 'text/html');
    });
  }

  function navigateTab(url, direction, pushState) {
    if (activeRequest) activeRequest.abort();

    var id = ++navigationId;
    var controller = new AbortController();
    activeRequest = controller;
    setLoading(true);

    loadDocument(url, controller.signal).then(function (doc) {
      if (id !== navigationId) return;

      var currentSection = main.querySelector('.md-section-content');
      var nextSection = doc.querySelector('.md-section-content');
      if (!currentSection || !nextSection) {
        throw new Error('Unexpected page');
      }

      removeDynamicScripts();
      main.removeAttribute('data-nav-direction');
      main.dataset.tabDirection = direction;

      var imported = document.importNode(nextSection, true);
      currentSection.replaceWith(imported);

      document.title = doc.title;
      syncTabs(doc);
      syncDrawer(doc);
      if (pushState) {
        history.pushState({ ztncuiNav: true, kind: 'tab', index: activeIndex() }, '', url);
      }
      syncReturnTo();
      announce(doc.title);

      if (window.ztncuiBindContent) window.ztncuiBindContent(imported);

      var activeTab = main.querySelector('.md-tab.is-active');
      if (activeTab) activeTab.focus({ preventScroll: true });

      return loadScripts(doc, url, id);
    }).catch(function (error) {
      if (id !== navigationId || error.name === 'AbortError') return;
      setLoading(false);
      window.location.href = url;
    }).finally(function () {
      if (id !== navigationId) return;
      if (activeRequest === controller) activeRequest = null;
      setLoading(false);
    });
  }

  function navigatePage(url, direction, pushState) {
    if (activeRequest) activeRequest.abort();

    var id = ++navigationId;
    var controller = new AbortController();
    activeRequest = controller;
    setLoading(true);

    loadDocument(url, controller.signal).then(function (doc) {
      if (id !== navigationId) return;

      var nextMain = doc.getElementById('main-content');
      if (!nextMain) {
        throw new Error('Unexpected page');
      }

      removeDynamicScripts();
      main.removeAttribute('data-tab-direction');
      main.dataset.navDirection = direction;
      main.innerHTML = nextMain.innerHTML;

      document.title = doc.title;
      syncDrawer(doc);
      if (pushState) {
        history.pushState({ ztncuiNav: true, kind: 'drawer', index: activeNavIndex() }, '', url);
      }
      syncReturnTo();
      announce(doc.title);

      if (window.ztncuiBindContent) window.ztncuiBindContent(main);

      var heading = main.querySelector('h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
      window.scrollTo(0, 0);

      return loadScripts(doc, url, id);
    }).catch(function (error) {
      if (id !== navigationId || error.name === 'AbortError') return;
      setLoading(false);
      window.location.href = url;
    }).finally(function () {
      if (id !== navigationId) return;
      if (activeRequest === controller) activeRequest = null;
      setLoading(false);
    });
  }

  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest('a') : null;
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;

    var url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;

    if (main.contains(link) && link.closest('.md-tabs')) {
      var to = tabLinks().indexOf(link);
      if (to < 0) return;
      if (url.href === window.location.href) {
        event.preventDefault();
        return;
      }

      event.preventDefault();
      var from = activeIndex();
      navigateTab(url.href, to >= from ? 'next' : 'prev', true);
      return;
    }

    if (drawer && drawer.contains(link) && link.classList.contains('md-nav-item')) {
      var navTo = drawerLinks().indexOf(link);
      if (navTo < 0) return;
      if (url.href === window.location.href) {
        event.preventDefault();
        return;
      }

      event.preventDefault();
      var navFrom = activeNavIndex();
      navigatePage(url.href, navTo >= navFrom ? 'next' : 'prev', true);
    }
  }

  function canUseTabNavigation(targetUrl) {
    if (!main.querySelector('.md-section-content')) return false;

    var target = new URL(targetUrl, window.location.href);
    return tabLinks().some(function (link) {
      return new URL(link.href, window.location.href).pathname === target.pathname;
    });
  }

  function onPopState(event) {
    if (!event.state || (!event.state.ztncuiNav && !event.state.ztncuiTabs)) return;

    var targetUrl = window.location.href;
    var index = typeof event.state.index === 'number' ? event.state.index : -1;
    var isTabState = event.state.kind === 'tab' || event.state.ztncuiTabs === true;

    if (isTabState && canUseTabNavigation(targetUrl)) {
      var from = activeIndex();
      navigateTab(targetUrl, index >= from ? 'next' : 'prev', false);
    } else {
      var navFrom = activeNavIndex();
      navigatePage(targetUrl, index >= navFrom ? 'next' : 'prev', false);
    }
  }

  var hasTabs = !!main.querySelector('.md-tabs');
  var initialIndex = hasTabs ? activeIndex() : activeNavIndex();
  history.replaceState({
    ztncuiNav: true,
    kind: hasTabs ? 'tab' : 'drawer',
    index: initialIndex,
  }, '', window.location.href);
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', onPopState);
})();
