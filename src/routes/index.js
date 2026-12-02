/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const express = require('express');
const auth = require('../controllers/auth');
const i18n = require('../lib/i18n');
const authenticate = auth.authenticate;
const restrict = auth.restrict;
const router = express.Router();

function safeReturnTo(value) {
  const target = String(value || '/');
  if (!target.startsWith('/') || target.startsWith('//') || /[\r\n]/.test(target)) {
    return '/';
  }
  return target;
}

function flashText(req, value) {
  if (!value) return null;
  if (typeof value === 'object' && value.key) {
    return req.t(value.key, value.params);
  }
  return value;
}

/** Redirect logged user to controler page */
function guest_only(req, res, next) {
  if (req.session.user) {
    res.redirect('/controller');
  } else {
    next();
  }
}

// Persist the preferred UI language and return to the current page.
router.post('/locale', function(req, res) {
  const locale = i18n.normalizeLocale(req.body.locale) || i18n.DEFAULT_LOCALE;
  res.cookie('locale', locale, {
    maxAge: 365 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SESSION_SECURE === 'true',
  });
  res.redirect(safeReturnTo(req.body.returnTo));
});

/* GET home page. */
router.get('/', guest_only, function(req, res, next) {
  res.render('front_door', {title: 'ztncui'});
});

router.get('/logout', function(req, res) {
  req.session.destroy(function() {
    res.redirect('/');
  });
});

router.get('/login', guest_only, function(req, res) {
  let message = null;
  if (req.session.error) {
    const accessDenied = req.session.error === 'Access denied!'
      || (req.session.error && req.session.error.key === 'auth.accessDenied');
    if (!accessDenied) {
      message = flashText(req, req.session.error);
    }
  } else {
    message = flashText(req, req.session.success);
  }
  res.render('login', { title: req.t('title.login'), message: message });
});

router.post('/login', async function(req, res) {
  await authenticate(req.body.username, req.body.password, function(err, user) {
    if (user) {
      req.session.regenerate(function() {
        req.session.user = user;
        req.session.success = { key: 'auth.authenticatedAs', params: { name: user.name } };
        if (user.pass_set) {
          res.redirect(req.query.redirect || '/controller');
        } else {
          res.redirect('/users/' + user.name + '/password');
        }
      });
    } else {
      req.session.error = { key: 'auth.failed' };
      res.redirect('/login');
    }
  });
});
module.exports = router;
