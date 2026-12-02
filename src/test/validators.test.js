const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidRelayAddress,
  isValidPrefix,
  isIPv4,
  isIPv6,
  isIPv4OrIPv6,
  canonicalTarget,
} = require('../lib/validators');

test('relay addresses are 10 hex characters and not reserved', () => {
  assert.equal(isValidRelayAddress('deadbeef12'), true);
  assert.equal(isValidRelayAddress('DEADBEEF12'), true);
  assert.equal(isValidRelayAddress('0123456789'), true);
  assert.equal(isValidRelayAddress('deadbeef1'), false);
  assert.equal(isValidRelayAddress('deadbeef123'), false);
  assert.equal(isValidRelayAddress('zzzzzzzzzz'), false);
  assert.equal(isValidRelayAddress('0000000000'), false);
  assert.equal(isValidRelayAddress('00abcdef01'), false);
  assert.equal(isValidRelayAddress('ffabcdef01'), false);
});

test('prefix validation rejects non-canonical values', () => {
  assert.equal(isValidPrefix('24', 32), true);
  assert.equal(isValidPrefix('0', 32), true);
  assert.equal(isValidPrefix('33', 32), false);
  assert.equal(isValidPrefix('024', 32), false);
  assert.equal(isValidPrefix('24.0', 32), false);
});

test('IP address validation handles ip-address v10 throwing API', () => {
  assert.equal(isIPv4('10.0.0.1'), true);
  assert.equal(isIPv4('999.0.0.1'), false);
  assert.equal(isIPv6('fd00::1'), true);
  assert.equal(isIPv6('not-an-ip'), false);
  assert.equal(isIPv4OrIPv6('2001:db8::1'), true);
});

test('canonicalTarget normalizes IPv6 and leaves IPv4 alone', () => {
  assert.equal(canonicalTarget('fd00:0:0:0:0:0:0:1/64'), 'fd00::1/64');
  assert.equal(canonicalTarget('10.0.0.0/24'), '10.0.0.0/24');
  assert.equal(canonicalTarget('not-a-route'), 'not-a-route');
});
