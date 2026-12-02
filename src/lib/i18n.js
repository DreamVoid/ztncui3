/*
  ztncui - minimal server-side i18n.

  Catalogs live in src/locales and are loaded once at startup. The middleware
  attaches t()/locale to the response and request so both Pug views and
  controllers can render translated text. Client-side strings are exposed via
  a body data attribute and read by public/js/i18n.js.
*/

const fs = require('fs');
const path = require('path');

const DEFAULT_LOCALE = 'en';
const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'zh-CN', label: '简体中文' },
];
const SUPPORTED_LOCALES = LOCALES.map(item => item.code);

function loadCatalog(code) {
  const file = path.join(__dirname, '..', 'locales', code + '.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const catalogs = {};
for (const code of SUPPORTED_LOCALES) {
  catalogs[code] = loadCatalog(code);
}

// Only Simplified Chinese is available for now, so every zh-* tag maps to it.
function normalizeLocale(value) {
  if (!value) return null;
  const tag = String(value).trim().toLowerCase();
  if (!tag) return null;
  if (tag === 'zh' || tag.startsWith('zh-')) return 'zh-CN';
  if (tag === 'en' || tag.startsWith('en-')) return 'en';
  return null;
}

function resolveLocale(req) {
  const cookieLocale = normalizeLocale(req.cookies && req.cookies.locale);
  if (cookieLocale) return cookieLocale;

  if (typeof req.acceptsLanguages === 'function') {
    const accepted = req.acceptsLanguages('zh-CN', 'zh', 'en');
    const locale = normalizeLocale(accepted);
    if (locale) return locale;
  }

  return DEFAULT_LOCALE;
}

function translate(locale, key, params) {
  const catalog = catalogs[locale] || catalogs[DEFAULT_LOCALE];
  const fallback = catalogs[DEFAULT_LOCALE];
  let value = catalog[key];
  if (value === undefined) value = fallback[key];
  if (value === undefined) return key;

  return String(value).replace(/\{(\w+)\}/g, (match, name) => {
    if (params && Object.prototype.hasOwnProperty.call(params, name)) {
      return String(params[name]);
    }
    return match;
  });
}

function clientMessages(locale) {
  const catalog = catalogs[locale] || catalogs[DEFAULT_LOCALE];
  const fallback = catalogs[DEFAULT_LOCALE];
  const messages = {};

  for (const key of Object.keys(fallback)) {
    if (!key.startsWith('client.')) continue;
    const shortKey = key.slice('client.'.length);
    messages[shortKey] = catalog[key] !== undefined ? catalog[key] : fallback[key];
  }

  return messages;
}

function middleware(req, res, next) {
  const locale = resolveLocale(req);
  const t = (key, params) => translate(locale, key, params);

  res.locals.locale = locale;
  res.locals.htmlLang = locale;
  res.locals.locales = LOCALES;
  res.locals.t = t;
  res.locals.clientI18n = clientMessages(locale);
  res.locals.currentUrl = req.originalUrl;

  req.locale = locale;
  req.t = t;
  next();
}

module.exports = {
  DEFAULT_LOCALE,
  LOCALES,
  SUPPORTED_LOCALES,
  catalogs,
  normalizeLocale,
  resolveLocale,
  translate,
  clientMessages,
  middleware,
};
