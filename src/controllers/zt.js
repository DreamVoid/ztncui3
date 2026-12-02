/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const token = require('./token');
const { canonicalTarget } = require('../lib/validators');

const ZT_ADDR = process.env.ZT_ADDR || 'localhost:9993';
const ZT_URL = /^https?:\/\//.test(ZT_ADDR) ? ZT_ADDR : 'http://' + ZT_ADDR;
const ZT_TIMEOUT_MS = 5000;

async function ztRequest(path, { method = 'GET', body, timeout = ZT_TIMEOUT_MS } = {}) {
  const authToken = await token.get();
  const headers = { 'X-ZT1-Auth': authToken };
  let payload;

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const response = await fetch(ZT_URL + path, {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(timeout),
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = text;
    }
  }

  if (!response.ok) {
    const error = new Error('ZeroTier API ' + method + ' ' + path
      + ' failed: ' + response.status + ' ' + response.statusText);
    error.statusCode = response.status;
    error.body = data;
    throw error;
  }

  return data;
}
exports.ztRequest = ztRequest;

const get_zt_status = async function() {
  return ztRequest('/status');
}
exports.get_zt_status = get_zt_status;

const get_zt_address = async function() {
  return (await get_zt_status()).address;
}
exports.get_zt_address = get_zt_address;

exports.get_controller_status = async function() {
  return ztRequest('/controller');
}

exports.network_list = async function() {
  const nwids = await ztRequest('/controller/network');
  const networks = [];

  for (const nwid of nwids) {
    const network = await ztRequest('/controller/network/' + nwid);
    networks.push({ name: network.name, nwid: network.nwid });
  }
  return networks;
}

exports.network_list_meta = async function() {
  return ztRequest('/unstable/controller/network');
}

const network_detail = async function(nwid) {
  return ztRequest('/controller/network/' + nwid);
}
exports.network_detail = network_detail;

exports.network_create = async function(name) {
  const zt_address = await get_zt_address();
  return ztRequest('/controller/network/' + zt_address + '______', {
    method: 'POST',
    body: name,
  });
}

exports.network_delete = async function(nwid) {
  const network = await ztRequest('/controller/network/' + nwid, { method: 'DELETE' });
  network.deleted = true;
  return network;
}

exports.network_relays = async function(nwid) {
  const network = await network_detail(nwid);
  return Array.isArray(network.relays) ? network.relays : [];
}

exports.set_network_relays = async function(nwid, relays) {
  return ztRequest('/controller/network/' + nwid, {
    method: 'POST',
    body: { relays: relays },
  });
}

exports.ipAssignmentPools = async function(nwid, ipAssignmentPool, action) {
  const network = await network_detail(nwid);
  let ipAssignmentPools = network.ipAssignmentPools || [];

  if (action === 'add') {
    ipAssignmentPools.push(ipAssignmentPool);
  } else if (action === 'delete') {
    const pool = ipAssignmentPools.find(pool =>
      pool.ipRangeStart === ipAssignmentPool.ipRangeStart &&
      pool.ipRangeEnd === ipAssignmentPool.ipRangeEnd);
    ipAssignmentPools = ipAssignmentPools.filter(p => p != pool);
  }

  return ztRequest('/controller/network/' + nwid, {
    method: 'POST',
    body: { ipAssignmentPools: ipAssignmentPools },
  });
}

exports.ipAssignmentDelete = async function(nwid, id, ipAssignmentIndex) {
  const member = await member_detail(nwid, id);
  const ipAssignments = member.ipAssignments || [];
  ipAssignments.splice(Number(ipAssignmentIndex), 1);
  const updated = await ztRequest('/controller/network/' + nwid + '/member/' + id, {
    method: 'POST',
    body: { ipAssignments: ipAssignments },
  });
  updated.deleted = true;
  return updated;
}

exports.ipAssignmentAdd = async function(nwid, id, ipAssignment) {
  const member = await member_detail(nwid, id);
  const ipAssignments = member.ipAssignments || [];
  ipAssignments.push(ipAssignment.ipAddress);
  const updated = await ztRequest('/controller/network/' + nwid + '/member/' + id, {
    method: 'POST',
    body: { ipAssignments: ipAssignments },
  });
  updated.added = true;
  return updated;
}

exports.routes = async function(nwid, route, action) {
  const network = await network_detail(nwid);
  let routes = network.routes || [];
  route.target = canonicalTarget(route.target);

  const route_to_del = routes.find(rt => canonicalTarget(rt.target) === route.target);

  if (!route_to_del) {
    if (action === 'add') {
      routes.push(route);
    } else if (action === 'delete') {
      throw new Error('Cannot delete non-existent route target');
    }
  } else {
    if (action === 'add') {
      throw new Error('Route target is not unique');
    } else if (action === 'delete') {
      routes = routes.filter(rt => rt != route_to_del);
    }
  }

  return ztRequest('/controller/network/' + nwid, {
    method: 'POST',
    body: { routes: routes },
  });
}

exports.network_object = async function(nwid, object) {
  return ztRequest('/controller/network/' + nwid, {
    method: 'POST',
    body: object,
  });
}

exports.members = async function(nwid) {
  return ztRequest('/controller/network/' + nwid + '/member');
}

exports.members_bulk = async function(nwid) {
  return ztRequest('/unstable/controller/network/' + nwid + '/member');
}

const member_detail = async function(nwid, id) {
  return ztRequest('/controller/network/' + nwid + '/member/' + id);
}
exports.member_detail = member_detail;

exports.member_object = async function(nwid, id, object) {
  return ztRequest('/controller/network/' + nwid + '/member/' + id, {
    method: 'POST',
    body: object,
  });
}

exports.member_delete = async function(nwid, id) {
  const member = await ztRequest('/controller/network/' + nwid + '/member/' + id, {
    method: 'DELETE',
  });
  member.deleted = true;
  return member;
}

exports.network_easy_setup = async function(nwid,
                                            routes,
                                            ipAssignmentPools,
                                            v4AssignMode) {
  return ztRequest('/controller/network/' + nwid, {
    method: 'POST',
    body: {
      ipAssignmentPools: ipAssignmentPools,
      routes: routes,
      v4AssignMode: v4AssignMode,
    },
  });
}

exports.peers = async function() {
  try {
    return await ztRequest('/peer');
  } catch (err) {
    return [];
  }
}

exports.peer = async function(id) {
  try {
    return await ztRequest('/peer/' + id);
  } catch (error) {
    if (error.statusCode == 404) {
      return null;
    }
    throw error;
  }
}
