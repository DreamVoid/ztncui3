(function () {
  var key = 'ztncui-theme';
  var preference = 'system';
  try {
    preference = localStorage.getItem(key) || 'system';
  } catch (err) {
    preference = 'system';
  }
  var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var resolved = preference === 'dark' || (preference === 'system' && systemDark) ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;
})();
