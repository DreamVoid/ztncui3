/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const THEME_COOKIE = 'ztncui-theme';
const THEME_PREFERENCES = ['light', 'dark', 'system'];

function normalizeThemePreference(value) {
  return THEME_PREFERENCES.includes(value) ? value : 'system';
}

function themeForRequest(req) {
  const raw = req && req.cookies ? req.cookies[THEME_COOKIE] : undefined;
  const preference = normalizeThemePreference(raw);
  const source = THEME_PREFERENCES.includes(raw) ? 'cookie' : 'default';

  return {
    preference,
    source,
    explicit: preference === 'system' ? null : preference,
    colorScheme: preference === 'system' ? 'light dark' : preference,
  };
}

function middleware(req, res, next) {
  res.locals.theme = themeForRequest(req);
  next();
}

module.exports = {
  THEME_COOKIE,
  normalizeThemePreference,
  themeForRequest,
  middleware,
};
