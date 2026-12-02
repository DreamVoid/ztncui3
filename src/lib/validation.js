/*
  ztncui - ZeroTier network controller UI
  Copyright (C) 2017-2021  Key Networks (https://key-networks.com)
  Licensed under GPLv3 - see LICENSE for details.
*/

const { body } = require('express-validator');
const { isIPv4, isIPv6, isValidPrefix } = require('./validators');

// Resolve messages at validation time so req.t reflects the active locale.
const msg = key => (value, { req }) => (req && typeof req.t === 'function' ? req.t(key) : key);

const networkName = [
  body('name')
    .trim()
    .notEmpty().withMessage(msg('validation.networkNameRequired'))
    .isLength({ max: 255 }).withMessage(msg('validation.networkNameMax')),
];

const ipAssignmentPool = [
  body('ipRangeStart')
    .trim()
    .notEmpty().withMessage(msg('validation.ipRangeStartRequired'))
    .isIP().withMessage(msg('validation.ipRangeStartInvalid')),
  body('ipRangeEnd')
    .trim()
    .notEmpty().withMessage(msg('validation.ipRangeEndRequired'))
    .isIP().withMessage(msg('validation.ipRangeEndInvalid')),
];

const route = [
  body('target')
    .trim()
    .notEmpty().withMessage(msg('validation.routeTargetRequired'))
    .custom(value => {
      const parts = value.split('/');
      if (parts.length !== 2) return false;
      if (isIPv4(parts[0])) return isValidPrefix(parts[1], 32);
      if (isIPv6(parts[0])) return isValidPrefix(parts[1], 128);
      return false;
    }).withMessage(msg('validation.routeTargetInvalid')),
  body('via')
    .optional({ values: 'falsy' })
    .trim()
    .isIP().withMessage(msg('validation.gatewayInvalid')),
];

const easySetup = [
  body('networkCIDR')
    .trim()
    .notEmpty().withMessage(msg('validation.easyNetworkRequired'))
    .custom(value => {
      const parts = value.split('/');
      return parts.length === 2 && isIPv4(parts[0]) && isValidPrefix(parts[1], 32);
    }).withMessage(msg('validation.easyNetworkInvalid')),
  body('poolStart')
    .trim()
    .notEmpty().withMessage(msg('validation.easyPoolStartRequired'))
    .isIP(4).withMessage(msg('validation.easyPoolStartInvalid')),
  body('poolEnd')
    .trim()
    .notEmpty().withMessage(msg('validation.easyPoolEndRequired'))
    .isIP(4).withMessage(msg('validation.easyPoolEndInvalid')),
];

const password = [
  body('username')
    .trim()
    .notEmpty().withMessage(msg('validation.usernameRequired'))
    .isLength({ max: 255 }).withMessage(msg('validation.usernameMax')),
  body('password1')
    .notEmpty().withMessage(msg('validation.passwordRequired'))
    .isLength({ min: 10, max: 160 }).withMessage(msg('validation.passwordMin')),
  body('password2')
    .notEmpty().withMessage(msg('validation.passwordReenter'))
    .isLength({ min: 10, max: 160 }).withMessage(msg('validation.passwordMin'))
    .custom((value, { req }) => value === req.body.password1)
    .withMessage(msg('validation.passwordMismatch')),
];

module.exports = {
  networkName,
  ipAssignmentPool,
  route,
  easySetup,
  password,
};
