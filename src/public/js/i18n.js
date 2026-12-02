/* Client-side translations supplied by the server via body[data-i18n]. */
(function () {
  'use strict';

  var messages = {};
  try {
    messages = JSON.parse(document.body.dataset.i18n || '{}');
  } catch (err) {
    messages = {};
  }

  window.i18n = function (key, params) {
    var value = messages[key];
    if (value === undefined) return key;
    return String(value).replace(/\{(\w+)\}/g, function (match, name) {
      if (params && Object.prototype.hasOwnProperty.call(params, name)) {
        return String(params[name]);
      }
      return match;
    });
  };
})();
