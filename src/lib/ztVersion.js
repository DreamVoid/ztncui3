/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

function parseZtVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version || '').trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    revision: Number(match[3]),
  };
}

function versionAtLeast(version, major, minor, revision) {
  const parsed = typeof version === 'object' && version !== null
    ? version
    : parseZtVersion(version);
  if (!parsed) return false;
  const wantRevision = revision || 0;
  if (parsed.major !== major) return parsed.major > major;
  if (parsed.minor !== minor) return parsed.minor > minor;
  return parsed.revision >= wantRevision;
}

// Network-specific relays are a ZeroTier 1.16 preview feature.
function supportsNetworkRelays(version) {
  return versionAtLeast(version, 1, 16, 0);
}

// Controller-side member names/metadata arrived in ZeroTier 1.14.
function supportsMemberNames(version) {
  return versionAtLeast(version, 1, 14, 0);
}

function formatMemberVersion(member) {
  if (!member) return '';
  const major = Number(member.vMajor);
  const minor = Number(member.vMinor);
  const revision = Number(member.vRev);
  if (!Number.isFinite(major) || major <= 0) return '';
  return major + '.' + (Number.isFinite(minor) && minor >= 0 ? minor : 0)
    + '.' + (Number.isFinite(revision) && revision >= 0 ? revision : 0);
}

module.exports = {
  parseZtVersion,
  versionAtLeast,
  supportsNetworkRelays,
  supportsMemberNames,
  formatMemberVersion,
};
