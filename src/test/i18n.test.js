const test = require('node:test');
const assert = require('node:assert/strict');
const {
  catalogs,
  normalizeLocale,
  translate,
  clientMessages,
} = require('../lib/i18n');

test('normalizes Chinese locale variants to zh-CN', () => {
  assert.equal(normalizeLocale('zh'), 'zh-CN');
  assert.equal(normalizeLocale('zh-TW'), 'zh-CN');
  assert.equal(normalizeLocale('zh-Hans-CN'), 'zh-CN');
});

test('normalizes English and rejects unsupported locales', () => {
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('fr-FR'), null);
  assert.equal(normalizeLocale(''), null);
});

test('translates keys and interpolates parameters', () => {
  assert.equal(translate('zh-CN', 'nav.home'), '首页');
  assert.equal(
    translate('zh-CN', 'network.membersTitle', { count: 3 }),
    '成员（3）'
  );
});

test('falls back to English for a missing translation', () => {
  assert.equal(translate('en', 'nav.home'), 'Home');
  assert.equal(translate('zh-CN', 'does.not.exist'), 'does.not.exist');
});

test('English and Simplified Chinese catalogs contain the same keys', () => {
  const enKeys = Object.keys(catalogs.en).sort();
  const zhKeys = Object.keys(catalogs['zh-CN']).sort();
  assert.deepEqual(zhKeys, enKeys);
});

test('client messages are exposed without the client prefix', () => {
  const messages = clientMessages('zh-CN');
  assert.equal(messages.saved, '已保存');
  assert.equal(messages.confirmAction, '确认操作');
});
