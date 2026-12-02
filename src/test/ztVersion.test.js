const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseZtVersion,
  versionAtLeast,
  supportsNetworkRelays,
  supportsMemberNames,
  formatMemberVersion,
} = require('../lib/ztVersion');

test('parseZtVersion handles release strings', () => {
  assert.deepEqual(parseZtVersion('1.16.2'), { major: 1, minor: 16, revision: 2 });
  assert.deepEqual(parseZtVersion(' 1.14.0 build'), { major: 1, minor: 14, revision: 0 });
  assert.equal(parseZtVersion(''), null);
  assert.equal(parseZtVersion(undefined), null);
});

test('version comparisons', () => {
  assert.equal(versionAtLeast('1.16.0', 1, 16, 0), true);
  assert.equal(versionAtLeast('1.16.2', 1, 16, 0), true);
  assert.equal(versionAtLeast('1.15.9', 1, 16, 0), false);
  assert.equal(versionAtLeast('2.0.0', 1, 16, 0), true);
});

test('feature gates', () => {
  assert.equal(supportsNetworkRelays('1.16.0'), true);
  assert.equal(supportsNetworkRelays('1.15.5'), false);
  assert.equal(supportsMemberNames('1.14.0'), true);
  assert.equal(supportsMemberNames('1.12.2'), false);
});

test('formatMemberVersion', () => {
  assert.equal(formatMemberVersion({ vMajor: 1, vMinor: 16, vRev: 2 }), '1.16.2');
  assert.equal(formatMemberVersion({ vMajor: 0 }), '');
});
