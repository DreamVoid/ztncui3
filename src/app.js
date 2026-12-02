/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

try {
  process.loadEnvFile();
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const crypto = require('crypto');
const express = require('express');
const path = require('path');
const favicon = require('serve-favicon');
const logger = require('morgan');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const helmet = require('helmet');

const i18n = require('./lib/i18n');
const theme = require('./lib/theme');
const index = require('./routes/index');
const users = require('./routes/users');
const zt_controller = require('./routes/zt_controller');

const app = express();

const session_secret = process.env.SESSION_SECRET || Math.random().toString(36).substring(2, 12);

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');
app.set('trust proxy', 1);

// Cloudflare JavaScript Detections reads this nonce from the CSP header and
// adds it to the inline script it injects at the edge.
app.use(function(req, res, next) {
  res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
  next();
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      // Cloudflare Web Analytics serves its beacon from these origins.
      scriptSrc: [
        "'self'",
        (req, res) => "'nonce-" + res.locals.cspNonce + "'",
        'https://static.cloudflareinsights.com',
      ],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'", 'https://cloudflareinsights.com'],
      upgradeInsecureRequests: null,
    },
  },
}));
app.use(favicon(path.join(__dirname, 'public', 'favicon.ico')));
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(session({
  resave: false,
  saveUninitialized: false,
  secret: session_secret,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SESSION_SECURE === 'true',
  },
}));
app.use(cookieParser());
app.use(theme.middleware);
app.use(i18n.middleware);
app.use(express.static(path.join(__dirname, 'public')));

// Rendered pages depend on cookies and must not be reused from browser caches
// after a deployment.
app.use(function(req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
});

app.use('/', index);
app.use('/users', users);
app.use('/controller', zt_controller);

// catch 404 and render the error view
app.use(function(req, res) {
  res.status(404).render('error', {
    title: res.locals.t('title.notFound'),
    message: res.locals.t('error.notFoundMessage', { url: req.originalUrl }),
    error: {},
    navigate: { active: '' },
  });
});

// error handler
app.use(function(err, req, res, next) {
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  res.status(err.status || 500);
  res.render('error', {
    title: res.locals.t('title.error'),
    message: res.locals.message,
    error: res.locals.error,
    navigate: { active: '' },
  });
});

module.exports = app;
