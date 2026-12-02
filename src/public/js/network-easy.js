/* Easy network setup helper: generate a CIDR and matching IPv4 pool. */
(function () {
  'use strict';

  var t = typeof window.i18n === 'function' ? window.i18n : function (key) { return key; };

  function randomOctet() {
    return Math.floor(Math.random() * 255);
  }

  function int32ToIPv4(value) {
    return [
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff,
    ].join('.');
  }

  function cidrToPool(cidr) {
    var parts = String(cidr).split('/');
    var start = parts[0];
    var prefix = Number(parts[1]);
    var poolStart = document.getElementById('poolStart');
    var poolEnd = document.getElementById('poolEnd');
    var networkCIDR = document.getElementById('networkCIDR');
    if (!poolStart || !poolEnd || !networkCIDR) return;

    var valid = /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(start);
    if (!valid || !Number.isInteger(prefix) || prefix < 1 || prefix > 32) {
      poolStart.value = t('invalidCidr');
      poolEnd.value = t('invalidCidr');
      return;
    }

    var hostBits = 32 - prefix;
    var hostMask = (Math.pow(2, hostBits) - 1) >>> 0;
    var octets = start.split('.').map(Number);
    var network = (((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3]) >>> 0;
    network = (network & ~hostMask) >>> 0;
    var broadcast = (network + hostMask) >>> 0;

    networkCIDR.value = int32ToIPv4(network) + '/' + prefix;
    poolStart.value = int32ToIPv4((network + 1) >>> 0);
    poolEnd.value = int32ToIPv4((broadcast - 1) >>> 0);
  }

  function setup() {
    var generate = document.getElementById('genIPv4');
    var cidr = document.getElementById('networkCIDR');
    if (generate) {
      generate.addEventListener('click', function () {
        var generated = '10.' + randomOctet() + '.' + randomOctet() + '.0/24';
        if (cidr) cidr.value = generated;
        cidrToPool(generated);
      });
    }
    if (cidr) {
      cidr.addEventListener('change', function () { cidrToPool(cidr.value); });
    }
  }

  setup();
})();
