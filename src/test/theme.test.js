const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeThemePreference,
  themeForRequest,
  middleware,
} = require('../lib/theme');

test('theme preference defaults to system without a cookie', () => {
  const theme = themeForRequest({ cookies: {} });
  assert.equal(theme.preference, 'system');
  assert.equal(theme.source, 'default');
  assert.equal(theme.explicit, null);
  assert.equal(theme.colorScheme, 'light dark');
});

test('theme preference comes from a valid cookie', () => {
  const theme = themeForRequest({ cookies: { 'ztncui-theme': 'dark' } });
  assert.equal(theme.preference, 'dark');
  assert.equal(theme.source, 'cookie');
  assert.equal(theme.explicit, 'dark');
  assert.equal(theme.colorScheme, 'dark');
});

test('invalid theme cookies fall back to system', () => {
  assert.equal(normalizeThemePreference('purple'), 'system');
  const theme = themeForRequest({ cookies: { 'ztncui-theme': 'purple' } });
  assert.equal(theme.preference, 'system');
  assert.equal(theme.source, 'default');
});

test('theme middleware exposes the resolved theme to views', () => {
  const res = { locals: {} };
  let called = false;
  middleware({ cookies: { 'ztncui-theme': 'light' } }, res, () => {
    called = true;
  });
  assert.equal(called, true);
  assert.equal(res.locals.theme.preference, 'light');
  assert.equal(res.locals.theme.colorScheme, 'light');
});
