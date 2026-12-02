/*
  ztncui client behaviour: drawer, theme, confirmation dialogs, snackbar,
  copy buttons. Loaded as an external script; the page's only inline script is
  the nonce-protected theme bootstrap in head_layout.pug.
*/

(function () {
  'use strict';

  var THEME_KEY = 'ztncui-theme';
  var t = typeof window.i18n === 'function' ? window.i18n : function (key) { return key; };
  var reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function applyColorSchemeMeta(preference) {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', preference === 'system' ? 'light dark' : preference);
    }
  }

  function persistTheme(preference) {
    try {
      localStorage.setItem(THEME_KEY, preference);
    } catch (err) {
      /* storage may be disabled */
    }
    try {
      document.cookie = THEME_KEY + '=' + preference
        + '; Path=/; Max-Age=31536000; SameSite=Lax'
        + (window.location.protocol === 'https:' ? '; Secure' : '');
    } catch (err) {
      /* cookies may be disabled */
    }
  }

  function applyTheme(preference) {
    if (preference === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.dataset.theme = preference;
    }
    document.documentElement.dataset.themePreference = preference;
    applyColorSchemeMeta(preference);
    persistTheme(preference);

    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      var label = preference === 'system' ? t('themeSystem')
        : (preference === 'dark' ? t('themeDark') : t('themeLight'));
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label + t('themeHint'));
      var use = button.querySelector('use');
      if (use) {
        var icon = preference === 'system' ? 'brightness-auto'
          : (preference === 'dark' ? 'dark-mode' : 'light-mode');
        use.setAttribute('href', '/images/icons.svg#' + icon);
      }
    });
  }

  function currentPreference() {
    return document.documentElement.dataset.themePreference || 'system';
  }

  function cycleTheme() {
    var order = ['light', 'dark', 'system'];
    var next = order[(order.indexOf(currentPreference()) + 1) % order.length];
    applyTheme(next);
  }

  function setupThemeToggle() {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      button.addEventListener('click', cycleTheme);
    });
    applyTheme(currentPreference());
  }

  function setupDrawer() {
    var mobile = window.matchMedia('(max-width: 1024px)');
    var toggle = document.querySelector('[data-drawer-toggle]');
    var scrim = document.querySelector('[data-drawer-scrim]');

    function setScrim(open) {
      if (scrim) scrim.hidden = !open;
    }

    function openDrawer() {
      if (mobile.matches) {
        document.body.classList.add('drawer-open');
        setScrim(true);
      } else {
        document.body.classList.remove('drawer-closed');
      }
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
    }

    function closeDrawer() {
      if (mobile.matches) {
        document.body.classList.remove('drawer-open');
        setScrim(false);
      } else {
        document.body.classList.add('drawer-closed');
      }
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        var expanded = toggle.getAttribute('aria-expanded') === 'true';
        if (mobile.matches) {
          expanded ? closeDrawer() : openDrawer();
        } else {
          document.body.classList.contains('drawer-closed') ? openDrawer() : closeDrawer();
        }
      });
    }

    if (scrim) {
      scrim.addEventListener('click', closeDrawer);
    }

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var target = event.target;
      if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      closeDrawer();
    });

    document.querySelectorAll('.md-navigation-drawer a').forEach(function (link) {
      link.addEventListener('click', function () {
        if (mobile.matches) closeDrawer();
      });
    });

    var initiallyOpen = !mobile.matches;
    document.body.classList.toggle('drawer-open', initiallyOpen);
    if (toggle) toggle.setAttribute('aria-expanded', initiallyOpen ? 'true' : 'false');
    setScrim(initiallyOpen);
  }

  function prefersReducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function setupRipples() {
    var rippleTargets = '.md-button, .md-icon-button, .md-tab, .md-nav-item, .md-menu-item, .md-accordion > summary, .md-details > summary';

    document.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || prefersReducedMotion()) return;

      var host = event.target.closest ? event.target.closest(rippleTargets) : null;
      if (!host) return;
      if (host.hasAttribute('disabled') || host.getAttribute('aria-disabled') === 'true') return;

      var rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      var radius = Math.hypot(
        Math.max(x, rect.width - x),
        Math.max(y, rect.height - y)
      );

      Array.prototype.slice.call(host.querySelectorAll('.md-ripple')).forEach(function (oldRipple) {
        oldRipple.remove();
      });

      var ripple = document.createElement('span');
      ripple.className = 'md-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.width = (radius * 2) + 'px';
      ripple.style.height = (radius * 2) + 'px';
      ripple.style.left = x + 'px';
      ripple.style.top = y + 'px';
      host.appendChild(ripple);

      var cleanup = function () {
        if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
      };
      ripple.addEventListener('animationend', cleanup, { once: true });
      setTimeout(cleanup, 700);
    });
  }

  var accordionOpenDuration = 250;
  var accordionCloseDuration = 150;
  var accordionOpenEasing = 'cubic-bezier(0.05, 0.7, 0.1, 1)';
  var accordionCloseEasing = 'cubic-bezier(0.3, 0, 0.8, 0.15)';

  function clearAccordionBodyStyles(body) {
    body.style.height = '';
    body.style.paddingTop = '';
    body.style.paddingBottom = '';
    body.style.borderTopWidth = '';
    body.style.borderBottomWidth = '';
    body.style.overflow = '';
  }

  function accordionMetrics(body) {
    var style = getComputedStyle(body);
    return {
      height: body.getBoundingClientRect().height,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      borderTopWidth: style.borderTopWidth,
      borderBottomWidth: style.borderBottomWidth,
    };
  }

  function trackAccordionAnimation(details, body, animation, targetOpen, complete) {
    details._mdAccordionAnimation = animation;
    details._mdAccordionTargetOpen = targetOpen;

    animation.onfinish = function () {
      if (details._mdAccordionAnimation !== animation) return;
      details._mdAccordionAnimation = null;
      details._mdAccordionTargetOpen = null;
      complete();
      animation.cancel();
    };

    animation.oncancel = function () {
      if (details._mdAccordionAnimation === animation) {
        details._mdAccordionAnimation = null;
        details._mdAccordionTargetOpen = null;
      }
    };
  }

  function finalizeAccordion(details, body, open) {
    var animation = details._mdAccordionAnimation;
    details._mdAccordionAnimation = null;
    details._mdAccordionTargetOpen = null;
    details.open = !!open;
    details.classList.remove('is-closing');
    if (animation) animation.cancel();
    clearAccordionBodyStyles(body);
  }

  function openAccordion(details, body) {
    details.classList.remove('is-closing');
    details.open = true;

    var metrics = accordionMetrics(body);
    body.style.overflow = 'hidden';
    body.style.height = '0px';
    body.style.paddingTop = '0px';
    body.style.paddingBottom = '0px';
    body.style.borderTopWidth = '0px';
    body.style.borderBottomWidth = '0px';

    var animation = body.animate([
      {
        height: '0px',
        paddingTop: '0px',
        paddingBottom: '0px',
        borderTopWidth: '0px',
        borderBottomWidth: '0px',
      },
      {
        height: metrics.height + 'px',
        paddingTop: metrics.paddingTop,
        paddingBottom: metrics.paddingBottom,
        borderTopWidth: metrics.borderTopWidth,
        borderBottomWidth: metrics.borderBottomWidth,
      },
    ], {
      duration: accordionOpenDuration,
      easing: accordionOpenEasing,
      fill: 'both',
    });

    trackAccordionAnimation(details, body, animation, true, function () {
      clearAccordionBodyStyles(body);
    });
  }

  function closeAccordion(details, body) {
    var metrics = accordionMetrics(body);
    details.classList.add('is-closing');
    body.style.overflow = 'hidden';
    body.style.height = metrics.height + 'px';
    body.style.paddingTop = metrics.paddingTop;
    body.style.paddingBottom = metrics.paddingBottom;
    body.style.borderTopWidth = metrics.borderTopWidth;
    body.style.borderBottomWidth = metrics.borderBottomWidth;

    var animation = body.animate([
      {
        height: metrics.height + 'px',
        paddingTop: metrics.paddingTop,
        paddingBottom: metrics.paddingBottom,
        borderTopWidth: metrics.borderTopWidth,
        borderBottomWidth: metrics.borderBottomWidth,
      },
      {
        height: '0px',
        paddingTop: '0px',
        paddingBottom: '0px',
        borderTopWidth: '0px',
        borderBottomWidth: '0px',
      },
    ], {
      duration: accordionCloseDuration,
      easing: accordionCloseEasing,
      fill: 'both',
    });

    trackAccordionAnimation(details, body, animation, false, function () {
      details.open = false;
      details.classList.remove('is-closing');
      clearAccordionBodyStyles(body);
    });
  }

  function animateAccordion(details) {
    var body = details.querySelector('.md-accordion__body') || details.querySelector('.md-details__body');
    if (!body || typeof body.animate !== 'function' || prefersReducedMotion()) return false;

    if (details._mdAccordionAnimation) {
      finalizeAccordion(details, body, details._mdAccordionTargetOpen);
    }

    if (details.open) closeAccordion(details, body);
    else openAccordion(details, body);
    return true;
  }

  function setupAccordions() {
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented) return;

      var summary = event.target.closest ? event.target.closest('summary') : null;
      if (!summary) return;

      var details = summary.closest('details.md-accordion, details.md-details');
      if (!details || summary.parentElement !== details) return;
      if (!animateAccordion(details)) return;

      event.preventDefault();
    });
  }

  var snackbarTimer = null;
  var snackbarExitTimer = null;

  function hideSnackbar() {
    var snackbar = document.getElementById('snackbar');
    if (!snackbar || snackbar.hidden) return;

    if (snackbarTimer) {
      clearTimeout(snackbarTimer);
      snackbarTimer = null;
    }
    if (snackbarExitTimer) clearTimeout(snackbarExitTimer);

    snackbar.classList.remove('is-visible');
    snackbarExitTimer = setTimeout(function () {
      snackbar.hidden = true;
      snackbarExitTimer = null;
    }, prefersReducedMotion() ? 0 : 200);
  }

  function showSnackbar(message, type) {
    var snackbar = document.getElementById('snackbar');
    if (!snackbar) return;

    if (snackbarTimer) clearTimeout(snackbarTimer);
    if (snackbarExitTimer) {
      clearTimeout(snackbarExitTimer);
      snackbarExitTimer = null;
    }

    snackbar.textContent = message;
    snackbar.classList.toggle('md-snackbar--error', type === 'error');
    var wasVisible = snackbar.classList.contains('is-visible');
    snackbar.hidden = false;

    if (!wasVisible) {
      snackbar.classList.remove('is-visible');
      void snackbar.offsetWidth;
      snackbar.classList.add('is-visible');
    }

    snackbarTimer = setTimeout(hideSnackbar, 4000);
  }

  window.showSnackbar = showSnackbar;

  function setupConfirmDialogs(root) {
    (root || document).querySelectorAll('form[data-confirm]').forEach(function (form) {
      if (form.dataset.confirmBound === 'true') return;
      form.dataset.confirmBound = 'true';
      form.addEventListener('submit', function (event) {
        if (form.dataset.confirmed === 'true') return;
        event.preventDefault();

        var dialog = document.getElementById('confirm-dialog');
        if (!dialog) {
          dialog = document.createElement('dialog');
          dialog.id = 'confirm-dialog';
          dialog.className = 'md-dialog';
          dialog.innerHTML = '<h2></h2>'
            + '<p data-confirm-message></p>'
            + '<div class="md-dialog__actions">'
            + '<button type="button" class="md-button md-button--text" data-confirm-cancel></button>'
            + '<button type="button" class="md-button md-button--danger" data-confirm-ok></button>'
            + '</div>';
          document.body.appendChild(dialog);
        }

        dialog.querySelector('h2').textContent = t('confirmAction');
        dialog.querySelector('[data-confirm-cancel]').textContent = t('cancel');
        dialog.querySelector('[data-confirm-ok]').textContent = t('confirm');
        dialog.querySelector('[data-confirm-message]').textContent =
          form.dataset.confirm || t('areYouSure');
        dialog.showModal();

        var cancel = dialog.querySelector('[data-confirm-cancel]');
        var ok = dialog.querySelector('[data-confirm-ok]');

        function cleanup() {
          cancel.removeEventListener('click', onCancel);
          ok.removeEventListener('click', onOk);
          dialog.removeEventListener('cancel', onCancel);
        }

        function onCancel() {
          cleanup();
          dialog.close();
        }

        function onOk() {
          cleanup();
          dialog.close();
          form.dataset.confirmed = 'true';
          form.requestSubmit();
        }

        cancel.addEventListener('click', onCancel);
        ok.addEventListener('click', onOk);
        dialog.addEventListener('cancel', onCancel);
      });
    });
  }

  function setupCopyButtons(root) {
    (root || document).querySelectorAll('[data-copy]').forEach(function (button) {
      if (button.dataset.copyBound === 'true') return;
      button.dataset.copyBound = 'true';
      button.addEventListener('click', function () {
        var value = button.dataset.copy;
        if (!value) return;
        var done = function () { showSnackbar(t('copied')); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(value).then(done).catch(function () {
            showSnackbar(t('copyFailed'), 'error');
          });
        } else {
          showSnackbar(t('clipboardUnavailable'), 'error');
        }
      });
    });
  }

  function setupLocaleMenu() {
    var menu = document.querySelector('[data-locale-menu]');
    if (!menu) return;

    var toggle = menu.querySelector('[data-locale-toggle]');
    var panel = menu.querySelector('[data-locale-panel]');
    if (!toggle || !panel) return;

    function items() {
      return Array.prototype.slice.call(panel.querySelectorAll('.md-menu-item'));
    }

    function close() {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }

    function open() {
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      var list = items();
      var selected = panel.querySelector('.md-menu-item.is-selected') || list[0];
      if (selected) selected.focus();
    }

    toggle.addEventListener('click', function (event) {
      event.stopPropagation();
      if (panel.hidden) open(); else close();
    });

    document.addEventListener('click', function (event) {
      if (!menu.contains(event.target)) close();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !panel.hidden) {
        close();
        toggle.focus();
      }
    });

    panel.addEventListener('keydown', function (event) {
      var list = items();
      if (list.length === 0) return;
      var index = list.indexOf(document.activeElement);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        list[(index + 1) % list.length].focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        list[(index - 1 + list.length) % list.length].focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        list[0].focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        list[list.length - 1].focus();
      }
    });

    panel.addEventListener('focusout', function (event) {
      if (menu.contains(event.relatedTarget)) return;
      setTimeout(function () {
        if (!menu.contains(document.activeElement)) close();
      }, 0);
    });

    items().forEach(function (item) {
      item.addEventListener('click', function (event) {
        if (item.value === menu.dataset.localeCurrent) {
          event.preventDefault();
          close();
          toggle.focus();
        }
      });
    });
  }

  window.ztncuiBindContent = function (root) {
    setupConfirmDialogs(root || document);
    setupCopyButtons(root || document);
  };

  setupThemeToggle();
  setupDrawer();
  setupRipples();
  setupAccordions();
  window.ztncuiBindContent(document);
  setupLocaleMenu();
})();
