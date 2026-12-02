const test = require('node:test');
const assert = require('node:assert/strict');
const { computePeerDisplay, resolveLatency } = require('../lib/peerStatus');

test('controller member is labelled controller', () => {
  const display = computePeerDisplay(null, 'bf0f141f86', 'bf0f141f86');
  assert.equal(display.state, 'CONTROLLER');
  assert.equal(display.labelKey, 'peer.controller');
  assert.equal(display.endpoint, null);
});

test('missing peer data is reported as offline', () => {
  const display = computePeerDisplay(null, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'OFFLINE');
  assert.equal(display.labelKey, 'peer.offline');
  assert.equal(display.latencyMs, null);
  assert.equal(display.endpoint, null);
});

test('known version with zero latency is online and keeps 0 ms', () => {
  const display = computePeerDisplay({
    latency: 0,
    version: '1.16.2',
    versionMajor: 1,
    paths: [{ address: '192.0.2.10/9993', preferred: true }],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'ONLINE');
  assert.equal(display.latencyMs, 0);
  assert.equal(display.endpoint, '192.0.2.10:9993');
});

test('negative latency is reported as offline', () => {
  const display = computePeerDisplay({
    latency: -1,
    version: '1.16.2',
    versionMajor: 1,
    paths: [{ address: '192.0.2.10/9993', preferred: true, active: true }],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'OFFLINE');
  assert.equal(display.labelKey, 'peer.offline');
  assert.equal(display.latencyMs, null);
  assert.equal(display.endpoint, '192.0.2.10:9993');
});

test('unknown peer version is reported as offline', () => {
  const display = computePeerDisplay({
    latency: 12,
    versionMajor: -1,
    paths: [{ address: '192.0.2.10/9993', preferred: true }],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'OFFLINE');
  assert.equal(display.latencyMs, null);
});

test('bonded peers use per-path latencyMean instead of a zero aggregate', () => {
  assert.equal(resolveLatency({
    latency: 0,
    isBonded: true,
    paths: [
      { preferred: false, latencyMean: 12.4 },
      { preferred: true, latencyMean: 8.6 },
    ],
  }), 9);
});

test('bonded member displays the preferred path latency', () => {
  const display = computePeerDisplay({
    latency: 0,
    isBonded: true,
    version: '1.14.2',
    versionMajor: 1,
    paths: [
      { address: '192.0.2.10/9993', preferred: false, latencyMean: 12.4 },
      { address: '198.51.100.8/9993', preferred: true, latencyMean: 0.6 },
    ],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'ONLINE');
  assert.equal(display.latencyMs, 1);
  assert.equal(display.endpoint, '198.51.100.8:9993');
});

test('sub-millisecond path latency is not rounded down to zero', () => {
  assert.equal(resolveLatency({
    latency: 0,
    paths: [{ preferred: true, latencyMean: 0.4 }],
  }), 0.4);
});

test('path latency falls back when latencyMean is zero', () => {
  assert.equal(resolveLatency({
    latency: 0,
    paths: [{ preferred: true, latencyMean: 0, latency: 7.4 }],
  }), 7);
});

test('bonded peer latency falls back to recent send/receive RTT', () => {
  const now = 1796370493598;
  const display = computePeerDisplay({
    latency: 0,
    isBonded: true,
    version: '1.16.0',
    versionMajor: 1,
    paths: [{
      address: '27.152.117.86/5169',
      preferred: true,
      latencyMean: 0,
      lastSend: now,
      lastReceive: now + 22,
      lastInAge: 400,
      lastOutAge: 422,
    }],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'ONLINE');
  assert.equal(display.latencyMs, 22);
  assert.equal(display.endpoint, '27.152.117.86:5169');
});

test('stale path timestamps are not used as an RTT estimate', () => {
  assert.equal(resolveLatency({
    latency: 0,
    paths: [{
      preferred: true,
      latencyMean: 0,
      lastSend: 1000,
      lastReceive: 1025,
      lastInAge: 120000,
      lastOutAge: 120000,
    }],
  }), 0);
});

test('RTT fallback chooses the best path when none is preferred', () => {
  assert.equal(resolveLatency({
    latency: 0,
    paths: [
      {
        preferred: false,
        latencyMean: 0,
        lastSend: 1000,
        lastReceive: 1384,
        lastInAge: 100,
        lastOutAge: 484,
      },
      {
        preferred: false,
        latencyMean: 0,
        lastSend: 1000,
        lastReceive: 1023,
        lastInAge: 100,
        lastOutAge: 123,
      },
    ],
  }), 23);
});

test('bonded peers use per-path latencyMean when aggregate is invalid', () => {
  assert.equal(resolveLatency({
    latency: -1,
    isBonded: true,
    paths: [
      { preferred: false, latencyMean: 12.4 },
      { preferred: true, latencyMean: 8.6 },
    ],
  }), 9);
});

test('tunneled peers with valid peer data are online', () => {
  const display = computePeerDisplay({
    latency: 12,
    tunneled: true,
    version: '1.16.2',
    versionMajor: 1,
    paths: [],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.state, 'ONLINE');
  assert.equal(display.labelKey, 'peer.online');
  assert.equal(display.latencyMs, 12);
});

test('endpoint uses the preferred path and formats IPv6 safely', () => {
  const display = computePeerDisplay({
    latency: 1,
    version: '1.16.2',
    versionMajor: 1,
    paths: [
      { address: '2001:db8::1/9993', preferred: false },
      { address: '2001:db8::2/9993', preferred: true },
    ],
  }, 'deadbeef01', 'bf0f141f86');
  assert.equal(display.endpoint, '[2001:db8::2]:9993');
});
