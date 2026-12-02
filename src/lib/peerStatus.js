/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const { formatMemberVersion } = require('./ztVersion');

// ZeroTier reports -1 when latency is unknown. Other negative values appear
// for stale peers and are not usable measurements either.
function validLatency(value) {
  const latency = Number(value);
  return Number.isFinite(latency) && latency >= 0 ? latency : null;
}

function normalizeLatency(value) {
  const latency = validLatency(value);
  if (latency === null) return null;
  return latency >= 0.5 ? Math.round(latency) : Math.round(latency * 10) / 10;
}

function pathLatency(peer) {
  if (!Array.isArray(peer && peer.paths)) return null;

  const measuredPaths = peer.paths
    .map(path => {
      const samples = [path.latencyMean, path.latency]
        .map(validLatency)
        .filter(value => value !== null && value > 0);
      return { path, latency: samples.length > 0 ? samples[0] : null };
    })
    .filter(item => item.latency !== null);
  if (measuredPaths.length === 0) return null;

  const preferred = measuredPaths.find(item => item.path.preferred);
  return normalizeLatency((preferred || measuredPaths[0]).latency);
}

// Bonded peers often report latencyMean=0 even while they are active. When
// the last packet send and receive are recent, their difference is a useful
// RTT estimate for that path.
function pathRttEstimate(peer) {
  if (!Array.isArray(peer && peer.paths)) return null;

  const estimates = peer.paths
    .map(path => {
      const sent = Number(path.lastSend);
      const received = Number(path.lastReceive);
      const lastInAge = Number(path.lastInAge);
      const lastOutAge = Number(path.lastOutAge);
      const diff = received - sent;

      if (!Number.isFinite(diff) || diff <= 0 || diff > 5000) return null;
      if (!Number.isFinite(lastInAge) || !Number.isFinite(lastOutAge)) return null;
      if (lastInAge > 60000 || lastOutAge > 60000) return null;

      return { path, latency: diff };
    })
    .filter(item => item !== null);
  if (estimates.length === 0) return null;

  const preferred = estimates.find(item => item.path.preferred);
  if (preferred) return normalizeLatency(preferred.latency);

  const best = estimates.reduce((lowest, item) => (
    item.latency < lowest.latency ? item : lowest
  ));
  return normalizeLatency(best.latency);
}

function resolveLatency(peer) {
  if (!peer) return null;

  const pathMean = pathLatency(peer);
  if (pathMean !== null) return pathMean;

  const direct = normalizeLatency(peer.latency);
  if (direct !== null && direct > 0) return direct;

  const estimated = pathRttEstimate(peer);
  return estimated !== null ? estimated : direct;
}

function formatPathAddress(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const address = value.trim();
  const separator = address.lastIndexOf('/');
  if (separator <= 0) return address;

  const host = address.slice(0, separator);
  const port = address.slice(separator + 1);
  if (!port) return host;

  const formattedHost = host.includes(':') && host.charAt(0) !== '[' ? '[' + host + ']' : host;
  return formattedHost + ':' + port;
}

function peerEndpoint(peer) {
  if (!peer || !Array.isArray(peer.paths)) return null;

  const paths = peer.paths.slice().sort((a, b) => Number(b.preferred) - Number(a.preferred));
  for (const path of paths) {
    const endpoint = formatPathAddress(path.address);
    if (endpoint) return endpoint;
  }

  return null;
}

function computePeerDisplay(peer, memberId, controllerAddress) {
  const version = (peer && peer.version) || '';
  const role = (peer && peer.role) || '';
  const endpoint = peerEndpoint(peer);

  if (controllerAddress && memberId === controllerAddress) {
    return {
      state: 'CONTROLLER',
      labelKey: 'peer.controller',
      latencyMs: null,
      endpoint: null,
      version,
      role,
      bonded: false,
    };
  }

  if (!peer) {
    return {
      state: 'OFFLINE',
      labelKey: 'peer.offline',
      latencyMs: null,
      endpoint: null,
      version: '',
      role: '',
      bonded: false,
    };
  }

  const latencyMs = resolveLatency(peer);
  const rawLatency = Number(peer.latency);
  const versionMajor = Number(peer.versionMajor);
  // Match the original ztncui rule: only -1 marks missing peer data.
  const online = Number.isFinite(rawLatency) && rawLatency !== -1
    && Number.isFinite(versionMajor) && versionMajor !== -1;
  const bonded = !!peer.isBonded;

  if (online) {
    return {
      state: 'ONLINE',
      labelKey: 'peer.online',
      latencyMs,
      endpoint,
      version,
      role,
      bonded,
    };
  }

  return {
    state: 'OFFLINE',
    labelKey: 'peer.offline',
    latencyMs: null,
    endpoint,
    version,
    role,
    bonded,
  };
}

// Used when the controller does not expose a peer record but the controller
// member record contains the client version reported at config request time.
function memberVersion(member) {
  return formatMemberVersion(member);
}

module.exports = {
  computePeerDisplay,
  resolveLatency,
  memberVersion,
};
