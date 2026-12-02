/* Inline network name editor, shared by every network section. */
(function () {
  'use strict';

  var t = typeof window.i18n === 'function' ? window.i18n : function (key) { return key; };

  function partsFor(element) {
    var title = element.closest ? element.closest('.md-network-title') : null;
    if (!title) return null;

    return {
      title: title,
      display: title.querySelector('[data-network-name-display]'),
      form: title.querySelector('[data-network-name-form]'),
      input: title.querySelector('[data-network-name-input]'),
      name: title.querySelector('[data-network-name]'),
      edit: title.querySelector('[data-edit-network-name]'),
      cancel: title.querySelector('[data-edit-network-name-cancel]'),
    };
  }

  function closeEditor(parts) {
    if (!parts.form || !parts.display) return;
    parts.form.hidden = true;
    parts.display.hidden = false;
    if (parts.edit) parts.edit.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (event) {
    var edit = event.target.closest ? event.target.closest('[data-edit-network-name]') : null;
    if (edit) {
      var parts = partsFor(edit);
      if (!parts || !parts.input || !parts.form || !parts.display || !parts.name) return;
      parts.display.hidden = true;
      parts.form.hidden = false;
      parts.input.value = parts.name.textContent.trim();
      parts.input.focus();
      parts.input.select();
      return;
    }

    var cancel = event.target.closest ? event.target.closest('[data-edit-network-name-cancel]') : null;
    if (cancel) {
      var cancelParts = partsFor(cancel);
      if (cancelParts) closeEditor(cancelParts);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var parts = partsFor(event.target);
    if (parts && parts.form && !parts.form.hidden) closeEditor(parts);
  });

  document.addEventListener('submit', function (event) {
    var form = event.target.closest ? event.target.closest('[data-network-name-form]') : null;
    if (!form) return;

    event.preventDefault();
    var parts = partsFor(form);
    if (!parts || !parts.input || !parts.name) return;

    fetch(form.action, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ name: parts.input.value }).toString(),
    }).then(function (response) {
      if (!response.ok) throw new Error(t('requestFailed', { status: response.status }));
      parts.name.textContent = parts.input.value;
      closeEditor(parts);
      if (window.showSnackbar) window.showSnackbar(t('renamed'));
    }).catch(function (err) {
      if (window.showSnackbar) window.showSnackbar(t('renameFailed', { message: err.message }), 'error');
    });
  });
})();
