/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const ipaddr = require('ip-address');

// Accepts canonical decimal prefixes only ("24", not "024").
function isValidPrefix(value, max) {
  if (typeof value !== 'string') return false;
  const num = Number(value);
  return Number.isInteger(num) && String(num) === value && num >= 0 && num <= max;
}

// ip-address v10 throws on invalid input instead of returning a validity flag.
function isIPv4(value) {
  try {
    new ipaddr.Address4(String(value));
    return true;
  } catch (err) {
    return false;
  }
}

function isIPv6(value) {
  try {
    new ipaddr.Address6(String(value));
    return true;
  } catch (err) {
    return false;
  }
}

function isIPv4OrIPv6(value) {
  return isIPv4(value) || isIPv6(value);
}

// Normalize IPv6 targets so duplicate detection works with different spellings.
function canonicalTarget(target) {
  const parts = String(target).split('/');
  if (parts.length !== 2) return String(target);
  try {
    const address = new ipaddr.Address6(parts[0]);
    return address.correctForm() + '/' + parts[1];
  } catch (err) {
    return String(target);
  }
}

// ZeroTier network relays are 10 hex digit node addresses. Reserved
// addresses are rejected here for a clearer error than the controller's
// silent normalization.
function isValidRelayAddress(address) {
  const value = String(address || '').trim();
  if (!/^[0-9a-fA-F]{10}$/.test(value)) return false;
  if (/^0+$/.test(value)) return false;
  const firstByte = parseInt(value.slice(0, 2), 16);
  return firstByte !== 0x00 && firstByte !== 0xff;
}

function normalizeRelayAddress(address) {
  return String(address || '').trim().toLowerCase();
}

module.exports = {
  isIPv4,
  isIPv6,
  isIPv4OrIPv6,
  isValidPrefix,
  canonicalTarget,
  isValidRelayAddress,
  normalizeRelayAddress,
};
