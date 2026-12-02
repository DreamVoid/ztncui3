/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const ipaddr = require('ip-address');
const storage = require('node-persist');
const zt = require('./zt');
const { validationResult } = require('express-validator');
const {
  isValidRelayAddress,
  normalizeRelayAddress,
  isIPv4,
  isIPv6,
  isIPv4OrIPv6,
} = require('../lib/validators');
const {
  supportsMemberNames,
  supportsNetworkRelays,
  formatMemberVersion,
} = require('../lib/ztVersion');
const { computePeerDisplay } = require('../lib/peerStatus');

const storageReady = storage.init({ dir: 'etc/storage' }).catch(err => {
  console.error('Unable to initialize member name storage:', err);
});

function validationErrors(req) {
  return validationResult(req).array();
}

// Object routes use the controller object name as the view name; translate the
// heading without changing the view lookup key.
function objectTitle(req, object) {
  const key = 'title.' + object;
  const translated = req.t(key);
  return translated === key ? req.t('title.object', { object: object }) : translated;
}

function toBool(value) {
  return value === true || value === 'true' || value === 'on' || value === '1';
}

async function getLocalMemberName(id) {
  try {
    await storageReady;
    return (await storage.getItem(id)) || '';
  } catch (err) {
    return '';
  }
}

async function setLocalMemberName(id, name) {
  try {
    await storageReady;
    await storage.setItem(id, name);
  } catch (err) {
    console.error('Unable to store member name locally:', err);
  }
}

async function removeLocalMemberName(id) {
  try {
    await storageReady;
    await storage.removeItem(id);
  } catch (err) {
    console.error('Unable to remove local member name:', err);
  }
}

function normalizeMemberList(memberIds) {
  // ZeroTier 1.12 returned an array of single-key objects.
  if (Array.isArray(memberIds)) {
    const map = {};
    for (const id of memberIds) {
      const key = Object.keys(id)[0];
      map[key] = Object.values(id)[0];
    }
    return map;
  }
  return memberIds || {};
}

async function getMembers(nwid, peers, ztAddress) {
  let members = [];

  try {
    const bulk = await zt.members_bulk(nwid);
    if (bulk && Array.isArray(bulk.data)) {
      members = bulk.data;
    }
  } catch (err) {
    // Older controllers do not expose the unstable bulk endpoint.
  }

  if (members.length === 0) {
    const memberIds = normalizeMemberList(await zt.members(nwid));
    members = await Promise.all(
      Object.keys(memberIds).map(id => zt.member_detail(nwid, id))
    );
  }

  for (const member of members) {
    member.name = member.name || await getLocalMemberName(member.id);
    member.peer = peers.find(x => x.address === member.id) || null;
    member.display = computePeerDisplay(member.peer, member.id, ztAddress);
    if (!member.display.version) {
      member.display.version = formatMemberVersion(member);
    }
  }

  return members;
}

async function get_network_with_members(nwid) {
  const [network, peers, zt_status] = await Promise.all([
    zt.network_detail(nwid),
    zt.peers(),
    zt.get_zt_status(),
  ]);
  const members = await getMembers(nwid, peers, zt_status.address);
  return {
    network: network,
    members: members,
    zt_address: zt_status.address,
    zt_status: zt_status,
  };
}

async function get_network_member(nwid, memberid) {
  const [network, member, peer, zt_status] = await Promise.all([
    zt.network_detail(nwid),
    zt.member_detail(nwid, memberid),
    zt.peer(memberid),
    zt.get_zt_status(),
  ]);
  member.name = member.name || await getLocalMemberName(memberid);
  member.peer = peer;
  member.display = computePeerDisplay(peer, memberid, zt_status.address);
  if (!member.display.version) {
    member.display.version = formatMemberVersion(member);
  }
  return {
    network: network,
    member: member,
    zt_status: zt_status,
  };
}

// ZT network controller home page
exports.index = async function(req, res) {
  const navigate =
    {
      active: 'controller_home',
    }

  try {
    const [zt_status, controller_status, networks] = await Promise.all([
      zt.get_zt_status(),
      zt.get_controller_status().catch(err => ({ error: err.message })),
      zt.network_list().catch(() => null),
    ]);
    res.render('index', {
      title: 'ztncui',
      navigate: navigate,
      zt_status: zt_status,
      controller_status: controller_status,
      network_count: networks ? networks.length : null,
    });
  } catch (err) {
    res.render('index', {
      title: 'ztncui',
      navigate: navigate,
      error: req.t('home.statusError', { error: err }),
    });
  }
};

// Display list of all networks on this ZT network controller
exports.network_list = async function(req, res) {
  const navigate =
    {
      active: 'networks',
    }

  try {
    let networks = null;
    try {
      const meta = await zt.network_list_meta();
      if (meta && Array.isArray(meta.data)) {
        networks = meta.data.map(network => ({
          nwid: network.nwid,
          name: network.name,
          memberCount: network.meta ? network.meta.totalMemberCount : null,
          authorizedCount: network.meta ? network.meta.authorizedMemberCount : null,
        }));
      }
    } catch (err) {
      // Older controllers do not expose the unstable network list.
    }
    if (!networks) {
      networks = await zt.network_list();
    }
    res.render('networks', {
      title: req.t('title.networks'),
      navigate: navigate,
      networks: networks,
    });
  } catch (err) {
    res.render('networks', {
      title: req.t('title.networks'),
      navigate: navigate,
      error: req.t('networks.fetchError', { error: err }),
    });
  }
};

// Display detail page for specific network
exports.network_detail = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/networks',
      section: 'members'
    }

  try {
    const { network, members, zt_address, zt_status } =
      await get_network_with_members(req.params.nwid);
    res.render('network_detail', {
      title: req.t('title.networkDetail', { name: network.name || network.nwid }),
      navigate: navigate,
      network: network,
      members: members,
      zt_address: zt_address,
      zt_status: zt_status,
    });
  } catch (err) {
    res.render('network_detail', {
      title: req.t('title.networkDetailFallback'),
      navigate: navigate,
      error: req.t('error.resolveNetworkDetail', { nwid: req.params.nwid, error: err }),
    });
  }
};

// Display Network create form on GET
exports.network_create_get = function(req, res) {
  const navigate =
    {
      active: 'add_network',
    }

  res.render('network_create', {title: req.t('title.createNetwork'), navigate: navigate});
};

// Handle Network create on POST
exports.network_create_post = async function(req, res) {
  const navigate =
    {
      active: 'add_network',
    }

  const errors = validationErrors(req);
  const name = { name: req.body.name };

  if (errors.length > 0) {
    res.render('network_create', {title: req.t('title.createNetwork'), navigate: navigate, name: name, errors: errors});
    return;
  } else {
    try {
      const network = await zt.network_create(name);
      res.redirect('/controller/network/' + network.nwid);
    } catch (err) {
      res.render('network_create', {
        title: req.t('title.createNetworkError'),
        navigate: navigate,
        name: name,
        error: req.t('networkCreate.error', { name: name.name }),
      });
    }
  }
};

// Display Network delete form on GET
exports.network_delete_get = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/networks'
    }

  try {
    const network = await zt.network_detail(req.params.nwid);
    res.render('network_delete', {title: req.t('title.deleteNetwork'), navigate: navigate,
                                    nwid: req.params.nwid, network: network});
  } catch (err) {
    res.render('network_delete', {title: req.t('title.deleteNetwork'), navigate: navigate, error: req.t('networkDelete.errorResolve', { nwid: req.params.nwid, error: err })});
  }
};

// Handle Network delete on POST
exports.network_delete_post = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/networks'
    }

  try {
    const network = await zt.network_delete(req.params.nwid);
    res.render('network_delete', {title: req.t('title.deleteNetwork'), navigate: navigate, network: network});
  } catch (err) {
    res.render('network_delete', {title: req.t('title.deleteNetwork'), navigate: navigate, error: req.t('networkDelete.errorDelete', { nwid: req.params.nwid, error: err })});
  }
};

// Network object GET
exports.network_object = async function(req, res) {
  const sectionMap =
    {
      ipAssignmentPools: 'pools',
      v4AssignMode: 'v4',
      v6AssignMode: 'v6'
    };
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: sectionMap[req.params.object] || req.params.object
    }

  try {
    const [network, zt_status] = await Promise.all([
      zt.network_detail(req.params.nwid),
      zt.get_zt_status().catch(() => null),
    ]);
    navigate.whence = '/controller/network/' + network.nwid;
    const view_model = {
      title: objectTitle(req, req.params.object),
      navigate: navigate,
      network: network,
      zt_status: zt_status,
      supports_relays: zt_status ? supportsNetworkRelays(zt_status.version) : false,
    };
    res.render(req.params.object, view_model, function(err, html) {
      if (err) {
        if (err.message.indexOf('Failed to lookup view') !== -1 ) {
          return res.render('not_implemented', view_model);
        }
        throw err;
      }
      res.send(html);
    });
  } catch (err) {
    res.render(req.params.object, {title: objectTitle(req, req.params.object), navigate: navigate, error: req.t('error.resolveNetworkDetail', { nwid: req.params.nwid, error: err })});
  }
}

// Handle Network rename form on POST
exports.name = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/networks'
    }

  const errors = validationErrors(req);
  const name = { name: req.body.name };

  if (errors.length > 0) {
    console.error('network name validation errors', errors.map(err => err.msg));
  } else {
    try {
      await zt.network_object(req.params.nwid, name);
    } catch (err) {
      console.error('Error renaming network ' + req.params.nwid, err);
    }
  }
  res.redirect('/controller/network/' + req.params.nwid);
};

// ipAssignmentPools POST
exports.ipAssignmentPools = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'pools'
    }

  const errors = validationErrors(req);

  const ipAssignmentPool =
    {
      ipRangeStart: req.body.ipRangeStart,
      ipRangeEnd: req.body.ipRangeEnd
    };

  if (errors.length > 0) {
    try {
      const network = await zt.network_detail(req.params.nwid);
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, ipAssignmentPool: ipAssignmentPool, network: network, errors: errors});
    } catch (err) {
      res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, error: req.t('pools.errorResolve', { nwid: req.params.nwid, error: err })});
    }
  } else {
    try {
      const network = await zt.ipAssignmentPools(req.params.nwid, ipAssignmentPool, 'add');
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, ipAssignmentPool: ipAssignmentPool, network: network});
    } catch (err) {
      res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, error: req.t('pools.errorApply', { nwid: req.params.nwid, error: err })});
    }
  }
}

// routes POST
exports.routes = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'routes'
    }

  const errors = validationErrors(req);

  const route =
    {
      target: req.body.target,
      via: req.body.via || null
    };

  if (errors.length > 0) {
    try {
      const network = await zt.network_detail(req.params.nwid);
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('routes', {title: req.t('title.routes'), navigate: navigate, route: route, network: network, errors: errors});
    } catch (err) {
      res.render('routes', {title: req.t('title.routes'), navigate: navigate, error: req.t('routes.errorResolve')});
    }
  } else {
    try {
      const network = await zt.routes(req.params.nwid, route, 'add');
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('routes', {title: req.t('title.routes'), navigate: navigate, route: route, network: network});
    } catch (err) {
      res.render('routes', {title: req.t('title.routes'), navigate: navigate, error: req.t('routes.errorAdd', { nwid: req.params.nwid, error: err })});
    }
  }
}

// route_delete GET
exports.route_delete = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'routes'
    }

  const route =
    {
      target: req.params.target_ip + '/' + req.params.target_prefix,
      via: null
    };


  try {
    const network = await zt.routes(req.params.nwid, route, 'delete');
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('routes', {title: req.t('title.routes'), navigate: navigate, route: route, network: network});
  } catch (err) {
    res.render('routes', {title: req.t('title.routes'), navigate: navigate, error: req.t('routes.errorDelete', { nwid: req.params.nwid, error: err })});
  }
}

// ipAssignmentPool_delete GET
exports.ipAssignmentPool_delete = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'pools'
    }

  const ipAssignmentPool =
    {
      ipRangeStart: req.params.ipRangeStart,
      ipRangeEnd: req.params.ipRangeEnd
    };


  try {
    const network = await zt.ipAssignmentPools(req.params.nwid, ipAssignmentPool, 'delete');
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, ipAssignmentPool: ipAssignmentPool, network: network});
  } catch (err) {
    res.render('ipAssignmentPools', {title: req.t('title.ipAssignmentPools'), navigate: navigate, error: req.t('pools.errorDelete', { nwid: req.params.nwid, error: err })});
  }
}

// private POST (compatibility with the old access control page)
exports.private = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'settings'
    }

  const update =
    {
      private: toBool(req.body.private)
    };

  try {
    await zt.network_object(req.params.nwid, update);
    res.redirect('/controller/network/' + req.params.nwid + '/settings');
  } catch (err) {
    res.render('private', {title: req.t('title.private'), navigate: navigate, error: req.t('private.error', { nwid: req.params.nwid, error: err })});
  }
}

// Network basics settings POST
exports.settings = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'settings'
    }

  const errors = [];
  const name = String(req.body.name || '').trim();
  if (!name) errors.push({ msg: req.t('validation.networkNameRequired') });
  if (name.length > 255) errors.push({ msg: req.t('validation.networkNameMax') });

  const mtu = Number(req.body.mtu);
  if (!Number.isInteger(mtu) || mtu < 1280 || mtu > 10000) {
    errors.push({ msg: req.t('validation.mtuRange') });
  }

  const multicastLimit = Number(req.body.multicastLimit);
  if (!Number.isInteger(multicastLimit) || multicastLimit < 1 || multicastLimit > 1024) {
    errors.push({ msg: req.t('validation.multicastRange') });
  }

  const update =
    {
      name: name,
      private: toBool(req.body.private),
      enableBroadcast: toBool(req.body.enableBroadcast),
      mtu: mtu,
      multicastLimit: multicastLimit
    };

  if (errors.length > 0) {
    try {
      const network = await zt.network_detail(req.params.nwid);
      Object.assign(network, update);
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('settings', {title: req.t('title.settings'), navigate: navigate, network: network, errors: errors});
    } catch (err) {
      res.render('settings', {title: req.t('title.settings'), navigate: navigate, error: req.t('settings.errorResolve', { nwid: req.params.nwid, error: err })});
    }
    return;
  }

  try {
    const network = await zt.network_object(req.params.nwid, update);
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('settings', {title: req.t('title.settings'), navigate: navigate, network: network, message: req.t('settings.saved')});
  } catch (err) {
    res.render('settings', {title: req.t('title.settings'), navigate: navigate, error: req.t('settings.errorSave', { nwid: req.params.nwid, error: err })});
  }
}

// v4AssignMode POST
exports.v4AssignMode = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'v4'
    }

  const v4AssignMode =
    {
      v4AssignMode: { zt: toBool(req.body.zt) }
    };

  try {
    const network = await zt.network_object(req.params.nwid, v4AssignMode);
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('v4AssignMode', {title: req.t('title.v4AssignMode'), navigate: navigate, network: network});
  } catch (err) {
    res.render('v4AssignMode', {title: req.t('title.v4AssignMode'), navigate: navigate, error: req.t('v4.error', { nwid: req.params.nwid, error: err })});
  }
}

// v6AssignMode POST
exports.v6AssignMode = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'v6'
    }

  const v6AssignMode =
    {
      v6AssignMode:
        {
          '6plane': toBool(req.body['6plane']),
          'rfc4193': toBool(req.body.rfc4193),
          'zt': toBool(req.body.zt)
        }
    };

  try {
    const network = await zt.network_object(req.params.nwid, v6AssignMode);
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('v6AssignMode', {title: req.t('title.v6AssignMode'), navigate: navigate, network: network});
  } catch (err) {
    res.render('v6AssignMode', {title: req.t('title.v6AssignMode'), navigate: navigate, error: req.t('v6.error', { nwid: req.params.nwid, error: err })});
  }
}

// dns POST
exports.dns = async function (req, res) {
  const navigate = {
    active: 'networks',
    whence: '',
    section: 'dns'
  };

  const dns = {
    dns: {
      domain: req.body.domain,
      servers: String(req.body.servers || '')
        .split('\n')
        .map(x => x.trim())
        .filter(ip => ip && isIPv4OrIPv6(ip))
    }
  };

  try {
    const network = await zt.network_object(req.params.nwid, dns);
    navigate.whence = '/controller/network/' + network.nwid;
    res.render('dns', {title: req.t('title.dns'), navigate: navigate, network: network});
  } catch (err) {
    res.render('dns', {title: req.t('title.dns'), navigate: navigate, error: req.t('dns.errorUpdate', { nwid: req.params.nwid, error: err })});
  }
}

// Render the relays page with peer information for each relay.
async function renderRelays(req, res, nwid, navigate, extra) {
  const [network, zt_status, peers] = await Promise.all([
    zt.network_detail(nwid),
    zt.get_zt_status().catch(() => null),
    zt.peers(),
  ]);

  const relays = (Array.isArray(network.relays) ? network.relays : []).map(address => {
    const relayAddress = normalizeRelayAddress(address);
    const peer = peers.find(item => item.address === relayAddress) || null;
    return {
      address: relayAddress,
      peer: peer,
      display: peer ? computePeerDisplay(peer, relayAddress, '') : {
        state: 'UNKNOWN',
        labelKey: 'peer.notLocalPeer',
        latencyMs: null,
        version: '',
        role: '',
        bonded: false,
      },
    };
  });

  navigate.whence = '/controller/network/' + network.nwid;
  res.render('relays', Object.assign({
    title: req.t('title.relays'),
    navigate: navigate,
    network: network,
    relays: relays,
    zt_status: zt_status,
    supports_relays: zt_status ? supportsNetworkRelays(zt_status.version) : false,
  }, extra || {}));
}

// GET request for the relays page
exports.relays_get = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'relays'
    }

  try {
    await renderRelays(req, res, req.params.nwid, navigate, {});
  } catch (err) {
    res.render('error', {
      title: req.t('title.error'),
      navigate: navigate,
      message: req.t('relays.errorResolve', { nwid: req.params.nwid, error: err.message }),
      error: {},
    });
  }
}

// Add a network-specific relay
exports.relays = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'relays'
    }

  const relay = normalizeRelayAddress(req.body.relay);
  const action = req.body.action === 'delete' ? 'delete' : 'add';

  try {
    const zt_status = await zt.get_zt_status();
    if (!supportsNetworkRelays(zt_status.version)) {
      return await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.errorVersion', { version: zt_status.version }),
      });
    }
    if (!isValidRelayAddress(relay)) {
      return await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.errorAddress'),
      });
    }

    const network = await zt.network_detail(req.params.nwid);
    let relays = (Array.isArray(network.relays) ? network.relays : [])
      .map(normalizeRelayAddress);

    if (action === 'add') {
      if (!relays.includes(relay)) relays.push(relay);
    } else {
      relays = relays.filter(address => address !== relay);
    }

    await zt.set_network_relays(req.params.nwid, relays);
    res.redirect('/controller/network/' + req.params.nwid + '/relays');
  } catch (err) {
    try {
      await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.errorUpdate', { nwid: req.params.nwid, error: err.message }),
      });
    } catch (innerErr) {
      res.render('error', {
        title: req.t('title.error'),
        navigate: navigate,
        message: req.t('relays.errorUpdateShort', { error: err.message }),
        error: {},
      });
    }
  }
}

// Delete a network-specific relay
exports.relays_delete = async function (req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'relays'
    }

  const relay = normalizeRelayAddress(req.params.relay);

  try {
    const zt_status = await zt.get_zt_status();
    if (!supportsNetworkRelays(zt_status.version)) {
      return await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.requires'),
      });
    }
    if (!isValidRelayAddress(relay)) {
      return await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.errorInvalid'),
      });
    }

    const network = await zt.network_detail(req.params.nwid);
    const relays = (Array.isArray(network.relays) ? network.relays : [])
      .map(normalizeRelayAddress)
      .filter(address => address !== relay);

    await zt.set_network_relays(req.params.nwid, relays);
    res.redirect('/controller/network/' + req.params.nwid + '/relays');
  } catch (err) {
    try {
      await renderRelays(req, res, req.params.nwid, navigate, {
        relay_error: req.t('relays.errorDelete', { nwid: req.params.nwid, error: err.message }),
      });
    } catch (innerErr) {
      res.render('error', {
        title: req.t('title.error'),
        navigate: navigate,
        message: req.t('relays.errorDeleteShort', { error: err.message }),
        error: {},
      });
    }
  }
}

// Display detail page for specific member
exports.member_detail = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'members'
    }

  try {
    const {network, member, zt_status} = await get_network_member(req.params.nwid, req.params.id);
    navigate.whence = '/controller/network/' + network.nwid + '#members';
    res.render('member_detail', {title: req.t('title.memberDetail'), navigate: navigate, network: network, member: member, zt_status: zt_status});
  } catch (err) {
    console.error(err);
    res.render('error', {title: req.t('title.error'), navigate: navigate, error: req.t('error.resolveMember', { id: req.params.id, nwid: req.params.nwid, error: err })});
  }
};

// Member object GET
exports.member_object = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'members'
    }

  try {
    const {network, member} = await get_network_member(req.params.nwid, req.params.id);
    navigate.whence = '/controller/network/' + network.nwid + '#members';
    const title = objectTitle(req, req.params.object);
    res.render(req.params.object, {title: title, navigate: navigate, network: network, member: member}, function(err, html) {
      if (err) {
        if (err.message.indexOf('Failed to lookup view') !== -1 ) {
          return res.render('not_implemented', {title: title, navigate: navigate, network: network, member: member});
        }
        throw err;
      }
      res.send(html);
    });
  } catch (err) {
    res.render(req.params.object, {title: objectTitle(req, req.params.object), navigate: navigate, error: req.t('error.resolveMember', { id: req.params.id, nwid: req.params.nwid, error: err })});
  }
}

// Easy network setup GET
exports.easy_get = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/network/' + req.params.nwid,
      section: 'easy'
    }

  try {
    const network = await zt.network_detail(req.params.nwid);
    res.render('network_easy', {title: req.t('title.easy'), navigate: navigate, network: network});
  } catch (err) {
    res.render('network_easy', {title: req.t('title.easy'), navigate: navigate, error: req.t('easy.errorResolve', { nwid: req.params.nwid, error: err })});
  }
}

// Easy network setup POST
exports.easy_post = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '/controller/networks',
      section: 'easy'
    }

  const errors = validationErrors(req);

  const ipAssignmentPools =
    [{
      ipRangeStart: req.body.poolStart,
      ipRangeEnd: req.body.poolEnd
    }];

  const routes =
    [{
      target: req.body.networkCIDR,
      via: null
    }];

  const v4AssignMode =
    {
      zt: true
    };

  if (errors.length > 0) {
    const previewNetwork =
      {
        ipAssignmentPools: ipAssignmentPools,
        routes: routes,
        v4AssignMode: v4AssignMode
      };

    res.render('network_easy', {title: req.t('title.easy'), navigate: navigate, network: previewNetwork, errors: errors});
  } else {
    try {
      const network = await zt.network_easy_setup(req.params.nwid,
                                                  routes,
                                                  ipAssignmentPools,
                                                  v4AssignMode);
      res.render('network_easy', {title: req.t('title.easy'), navigate: navigate, network: network, message: req.t('easy.success')});
    } catch (err) {
      res.render('network_easy', {title: req.t('title.easy'), navigate: navigate, error: req.t('easy.errorResolve', { nwid: req.params.nwid, error: err })});
    }
  }
}

// Easy members auth POST
exports.members = async function(req, res) {
  if (req.method !== 'POST') {
    return res.redirect('/controller/network/' + req.params.nwid + '#members');
  }

  const memberId = String(req.body.id || '').trim();
  if (!memberId) {
    return res.status(400).json({ error: req.t('error.memberIdRequired') });
  }

  try {
    if (req.body.auth !== undefined) {
      await zt.member_object(req.params.nwid, memberId, {
        authorized: req.body.auth === 'true' || req.body.auth === true,
      });
    } else if (req.body.activeBridge !== undefined) {
      await zt.member_object(req.params.nwid, memberId, {
        activeBridge: req.body.activeBridge === 'true' || req.body.activeBridge === true,
      });
    } else if (req.body.name !== undefined) {
      const name = String(req.body.name).trim().slice(0, 255);
      const zt_status = await zt.get_zt_status();
      if (supportsMemberNames(zt_status.version)) {
        try {
          await zt.member_object(req.params.nwid, memberId, { name: name });
        } catch (err) {
          await setLocalMemberName(memberId, name);
        }
      } else {
        await setLocalMemberName(memberId, name);
      }
    }
    res.sendStatus(204);
  } catch (err) {
    console.error('Error updating member ' + memberId, err);
    res.status(500).json({ error: req.t('error.memberUpdate', { error: err.message }) });
  }
}

// Member delete GET or POST
exports.member_delete = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'members'
    }

  try {
    const network = await zt.network_detail(req.params.nwid);
    let member = null;
    if (req.method === 'POST') {
      member = await zt.member_delete(req.params.nwid, req.params.id);
      if (member.deleted) {
        await removeLocalMemberName(member.id);
      }
    } else {
      member = await zt.member_detail(req.params.nwid, req.params.id);
    }
    member.name = member.name || await getLocalMemberName(member.id);

    navigate.whence = '/controller/network/' + network.nwid;
    res.render('member_delete', {title: req.t('title.deleteMemberFrom', { name: network.name }),
                                  navigate: navigate, network: network, member: member});
  } catch (err) {
    res.render('member_delete', {title: req.t('title.deleteMemberFromNetwork'), navigate: navigate,
                    error: req.t('error.resolveMember', { id: req.params.id, nwid: req.params.nwid, error: err })});
  }
}

// ipAssignment delete POST
exports.delete_ip = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'members'
    }

  try {
    const network = await zt.network_detail(req.params.nwid);
    const member = await zt.ipAssignmentDelete(req.params.nwid, req.params.id,
                                               req.params.index);
    navigate.whence = '/controller/network/' + network.nwid;
    res.redirect('/controller/network/' + network.nwid + '/member/' +
                 member.id + '/ipAssignments');
  } catch (err) {
    try {
      const network = await zt.network_detail(req.params.nwid);
      const member = await zt.member_detail(req.params.nwid, req.params.id);
      member.name = member.name || await getLocalMemberName(member.id);
      navigate.whence = '/controller/network/' + network.nwid;
      res.render('ipAssignments', {title: req.t('title.ipAssignments'), navigate: navigate,
        network: network, member: member,
        error: req.t('ipAssignments.errorDelete', { id: req.params.id, nwid: req.params.nwid, error: err })});
    } catch (innerErr) {
      res.render('error', {title: req.t('title.error'), navigate: navigate,
        message: req.t('ipAssignments.errorDeleteShort', { error: err.message }), error: {}});
    }
  }
}

// ipAssignments POST
exports.assign_ip = async function(req, res) {
  const navigate =
    {
      active: 'networks',
      whence: '',
      section: 'members'
    }

  try {
    var network = await zt.network_detail(req.params.nwid);
  } catch (err) {
    throw err;
  }

  const ipAddress = String(req.body.ipAddress || '').trim();
  const errors = [];

  if (!ipAddress) {
    errors.push({ msg: req.t('validation.ipAddressRequired') });
  } else if (!isIPv4OrIPv6(ipAddress)) {
    errors.push({ msg: req.t('validation.ipAddressInvalid') });
  } else {
    const inManagedRoute = (network.routes || []).some(item => {
      try {
        if (isIPv4(ipAddress) && isIPv4(String(item.target).split('/')[0])) {
          const ipv4 = new ipaddr.Address4(ipAddress);
          const target4 = new ipaddr.Address4(item.target);
          return ipv4.isInSubnet(target4);
        }
        if (isIPv6(ipAddress) && isIPv6(String(item.target).split('/')[0])) {
          const ipv6 = new ipaddr.Address6(ipAddress);
          const target6 = new ipaddr.Address6(item.target);
          return ipv6.isInSubnet(target6);
        }
      } catch (err) {
        return false;
      }
      return false;
    });
    if (!inManagedRoute) {
      errors.push({ msg: req.t('validation.ipAddressOutsideRoute') });
    }
  }

  const ipAssignment = { ipAddress: ipAddress };

  try {
    let member = await zt.member_detail(req.params.nwid, req.params.id);
    navigate.whence = '/controller/network/' + network.nwid;

    if (errors.length === 0) {
      member = await zt.ipAssignmentAdd(network.nwid, member.id, ipAssignment);
    }

    member.name = member.name || await getLocalMemberName(member.id);

    res.render('ipAssignments', {title: req.t('title.ipAssignments'), navigate: navigate,
                  ipAssignment: ipAssignment, network: network, member: member,
                                                               errors: errors.length > 0 ? errors : null});
  } catch (err) {
    res.render('ipAssignments', {title: req.t('title.ipAssignments'), navigate: navigate,
                    error: req.t('ipAssignments.errorResolveMember', { id: req.params.id, nwid: req.params.nwid, error: err })});
  }
}
