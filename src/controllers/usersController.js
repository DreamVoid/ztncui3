/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const fs = require('fs');
const argon2 = require('argon2');
const util = require('util');
const { validationResult } = require('express-validator');

const passwd_file = 'etc/passwd';

const readFile = util.promisify(fs.readFile);
const writeFile = util.promisify(fs.writeFile);
const chmod = util.promisify(fs.chmod);

let _users = null;

const get_users = async function() {
  if (_users) {
    return _users;
  } else {
    try {
      _users = JSON.parse(await readFile(passwd_file, 'utf8'));
      return _users;
    } catch(err) {
      throw(err);
    }
  }
}
exports.get_users = get_users;

const update_users = async function(users) {
  try {
    await writeFile(passwd_file, JSON.stringify(users), 'utf8');
    await chmod(passwd_file, 0600);

  } catch (err) {
    throw err;
  }
  _users = null;
  return await get_users();
}

exports.users_list = async function(req, res) {
  const navigate =
    {
      active: 'users',
    }

  try {
    const users = await get_users();
    res.render('users', { title: req.t('users.title'), navigate: navigate, message: req.t('users.listMessage'), users: users });
  } catch (err) {
    res.render('users', { title: req.t('users.title'), navigate: navigate, message: req.t('users.errorTitle'), users: null, error: req.t('users.listError', { error: err }) });
  }
}

exports.password_get = async function(req, res) {
  const navigate =
    {
      active: 'users',
    }

  const user =
    {
      name: req.params.name,
      password1: null,
      password2: null
    };
  res.render('password', { title: req.t('title.setPassword'), navigate: navigate, user: user, readonly: true, message: '' });
}

exports.password_post = async function(req, res) {
  const navigate =
    {
      active: 'users',
    }

  const errors = validationResult(req).array();

  if (errors.length > 0) {
    const user =
      {
        name: req.body.username,
        password1: req.body.password1,
        password2: req.body.password2
      };
    const message = req.t('password.checkErrors');
    res.render('password', { title: req.t('title.setPassword'), navigate: navigate, user: user, readonly: true, message: message, errors: errors });
  } else {
    let pass_set = true;
    if (req.body.pass_set === 'check') pass_set = false;

    const hash = await argon2.hash(req.body.password1);

    const user =
      {
        name: req.body.username,
        pass_set: pass_set,
        hash: hash
      };

    let users = await get_users();
    users[req.body.username] = user;

    users = await update_users(users);

    const message = req.t('password.success', { name: req.body.username });
    res.render('password', { title: req.t('title.setPassword'), navigate: navigate, user: user, readonly: true, message: message });
  }
}

exports.user_create_get = async function(req, res) {
  const navigate =
    {
      active: 'create_user',
    }

  const user =
    {
      name: null,
      password1: null,
      password2: null
    };

  res.render('password', { title: req.t('title.createAdminUser'), navigate: navigate, user: user, readonly: false});
}

exports.user_create_post = async function(req, res) {
  const navigate =
    {
      active: 'create_user',
    }

  res.redirect(307, '/users/' + req.body.username + '/password');
}

exports.user_delete = async function(req, res) {
  const navigate =
    {
      active: 'users',
    }

  try {
    let users = await get_users();
    const user = users[req.params.name];

    if (user && req.session.user.name === user.name) {
      return res.render('user_delete', {
        title: req.t('title.deleteUser'),
        navigate: navigate,
        user: user,
        self_delete: true,
      });
    }

    if (req.body.delete === 'delete') {
      if (user) {
        const deleted_user = { name: user.name };
        delete users[user.name];
        users = await update_users(users);
        return res.render('user_delete', {
          title: req.t('title.deletedUser'),
          navigate: navigate,
          user: deleted_user,
          deleted: true,
        });
      }
      return res.render('user_delete', {
        title: req.t('title.deleteUser'),
        navigate: navigate,
        user: null,
      });
    }

    return res.render('user_delete', {
      title: req.t('title.deleteUser'),
      navigate: navigate,
      user: user || null,
    });
  } catch (err) {
    res.render('user_delete', {
      title: req.t('title.deleteUser'),
      navigate: navigate,
      user: null,
      error: req.t('error.deleteUser', { error: err }),
    });
  }
}

