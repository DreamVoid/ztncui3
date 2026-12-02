/* ztncui member table interactions. */
(function () {
  'use strict';

  var t = typeof window.i18n === 'function' ? window.i18n : function (key) { return key; };

  function postMember(url, values) {
    var body = new URLSearchParams(values);
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    }).then(function (response) {
      if (!response.ok) {
        throw new Error(t('requestFailed', { status: response.status }));
      }
      if (window.showSnackbar) window.showSnackbar(t('saved'));
      return response;
    }).catch(function (err) {
      if (window.showSnackbar) window.showSnackbar(t('saveFailed', { message: err.message }), 'error');
      throw err;
    });
  }

  function setupMemberControls() {
    var table = document.querySelector('[data-members-table]');
    if (!table) return;
    var url = table.dataset.membersUrl;

    table.querySelectorAll('[data-member-auth]').forEach(function (input) {
      input.addEventListener('change', function () {
        input.disabled = true;
        postMember(url, { id: input.dataset.memberId, auth: input.checked ? 'true' : 'false' })
          .finally(function () { input.disabled = false; });
      });
    });

    table.querySelectorAll('[data-member-bridge]').forEach(function (input) {
      input.addEventListener('change', function () {
        input.disabled = true;
        postMember(url, { id: input.dataset.memberId, activeBridge: input.checked ? 'true' : 'false' })
          .finally(function () { input.disabled = false; });
      });
    });

    table.querySelectorAll('[data-member-name]').forEach(function (input) {
      input.addEventListener('change', function () {
        postMember(url, { id: input.dataset.memberId, name: input.value });
      });
    });
  }

  setupMemberControls();
})();
