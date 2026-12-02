/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const fs = require('fs');
const path = require('path');
const util = require('util');

const readFile = util.promisify(fs.readFile);

let _token = process.env.ZT_TOKEN;

function defaultTokenPaths() {
  if (process.env.ZT_HOME) {
    return [path.join(process.env.ZT_HOME, 'authtoken.secret')];
  }
  if (process.platform === 'win32') {
    return [
      path.join(process.env.ProgramData || 'C:\\ProgramData',
                'ZeroTier', 'One', 'authtoken.secret'),
      'C:\\ProgramData\\ZeroTier\\One\\authtoken.secret',
    ];
  }
  return ['/var/lib/zerotier-one/authtoken.secret'];
}

exports.get = async function() {
  if (_token) {
    return _token.trim();
  }

  let lastError = null;
  for (const tokenPath of defaultTokenPaths()) {
    try {
      _token = (await readFile(tokenPath, 'utf8')).trim();
      return _token;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Unable to read ZeroTier authtoken.secret');
}
