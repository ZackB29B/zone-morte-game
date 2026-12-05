/* WASTELAND - compatibilite Wii U Internet Browser
 * Utilise uniquement l'API GamePad officielle exposee par le navigateur Wii U.
 * Commandes non-combattantes : stick gauche = deplacement, croix = navigation,
 * A = valider, B = retour. Aucun acces aux fonctions de tir ou d'armement.
 */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var isWiiU = /Nintendo WiiU/i.test(ua) || !!(window.wiiu && window.wiiu.gamepad);
  if (!isWiiU) return;

  document.documentElement.className += ' wasteland-wiiu';
  document.body.className += ' wasteland-wiiu';

  var gp = window.wiiu && window.wiiu.gamepad;
  if (!gp || typeof gp.update !== 'function') {
    window.__WIIU_COMPAT = { detected: true, available: false };
    return;
  }

  var held = {};
  var deadZone = 0.34;
  var running = true;
  var KEY = {
    up: { key: 'w', code: 'KeyW', keyCode: 87 },
    down: { key: 's', code: 'KeyS', keyCode: 83 },
    left: { key: 'a', code: 'KeyA', keyCode: 65 },
    right: { key: 'd', code: 'KeyD', keyCode: 68 },
    menuUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
    menuDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
    menuLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
    menuRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
    confirm: { key: 'Enter', code: 'Enter', keyCode: 13 },
    back: { key: 'Escape', code: 'Escape', keyCode: 27 }
  };

  function send(type, info) {
    var ev;
    try {
      ev = document.createEvent('Event');
      ev.initEvent(type, true, true);
      try { Object.defineProperty(ev, 'key', { get: function () { return info.key; } }); } catch (e) {}
      try { Object.defineProperty(ev, 'code', { get: function () { return info.code; } }); } catch (e) {}
      try { Object.defineProperty(ev, 'keyCode', { get: function () { return info.keyCode; } }); } catch (e) {}
      try { Object.defineProperty(ev, 'which', { get: function () { return info.keyCode; } }); } catch (e) {}
      window.dispatchEvent(ev);
    } catch (e) {}
  }

  function setKey(name, down) {
    if (held[name] === down) return;
    held[name] = down;
    send(down ? 'keydown' : 'keyup', KEY[name]);
  }

  function flag(value, mask) {
    return (value & mask) !== 0;
  }

  function poll() {
    if (!running) return;
    var state;
    try {
      state = gp.update();
      if (!state || !gp.isEnabled || !gp.isDataValid) {
        setKey('up', false); setKey('down', false);
        setKey('left', false); setKey('right', false);
        return;
      }

      var lx = Number(state.lStickX) || 0;
      var ly = Number(state.lStickY) || 0;
      setKey('up', ly > deadZone);
      setKey('down', ly < -deadZone);
      setKey('left', lx < -deadZone);
      setKey('right', lx > deadZone);

      var h = Number(state.hold) || 0;
      setKey('menuUp', flag(h, 0x00000200));
      setKey('menuDown', flag(h, 0x00000100));
      setKey('menuLeft', flag(h, 0x00000800));
      setKey('menuRight', flag(h, 0x00000400));
      setKey('confirm', flag(h, 0x00008000));
      setKey('back', flag(h, 0x00004000));
    } catch (e) {
      // Ne jamais interrompre le jeu si l'API GamePad n'est pas disponible.
    }
  }

  window.__WIIU_COMPAT = {
    detected: true,
    available: true,
    stop: function () {
      running = false;
      for (var k in held) if (held.hasOwnProperty(k)) setKey(k, false);
    }
  };

  // Le navigateur Wii U est ancien : intervalle simple plutôt que dépendance
  // à Gamepad API, Pointer Events ou syntaxe JavaScript récente.
  window.setInterval(poll, 33);

  var style = document.createElement('style');
  style.type = 'text/css';
  style.textContent =
    'html.wasteland-wiiu,html.wasteland-wiiu body{width:100%;height:100%;overflow:hidden}' +
    'html.wasteland-wiiu body{font-size:12px;-webkit-text-size-adjust:100%}' +
    'html.wasteland-wiiu button,html.wasteland-wiiu input,html.wasteland-wiiu select{font-size:16px;min-height:34px}' +
    'html.wasteland-wiiu #stage{width:100%;height:100%;min-width:0;min-height:0}' +
    'html.wasteland-wiiu canvas{max-width:100%;max-height:100%}';
  (document.head || document.documentElement).appendChild(style);
})();
