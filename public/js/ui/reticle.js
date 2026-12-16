/* Zone Morte — moteur indépendant des viseurs HUD. */
(function(root){
  'use strict';
  const CROSSHAIR_STYLES = {
    auto:'Auto · selon l’arme', cross:'Croix classique', gapcross:'Croix aérée', tshape:'Forme en T', dot:'Point',
    circle:'Cercle', dotring:'Point + anneau', chevron:'Chevron', chevrons:'Double chevron', diamond:'Losange',
    square:'Carré', brackets:'Coins (brackets)', xcross:'Croix en X', triangle:'Triangle', star:'Étoile', military:'Militaire'
  };
  const chFx = { gap: 9, last: 0 };
  function drawCrosshair(g, p, ctx) {
    const { W, H, SETTINGS, WP, G } = ctx;
    const now = performance.now() / 1000, dt = Math.min(.05, Math.max(.001, now - (chFx.last || now))); chFx.last = now;
    const wp = (WP && WP[p.cur]) || WP.pistol, type = wp.type || 'rifle';
    const hx = W / 2, hy = H / 2, TAU = Math.PI * 2;
    const S = SETTINGS || {};
    const style = (S.crosshairStyle && S.crosshairStyle !== 'auto') ? S.crosshairStyle : null;
    const sc = Math.max(.5, Math.min(2.5, S.crosshairScale || 1));
    const th = Math.max(.5, Math.min(3, S.crosshairThickness || 1));
    const al = Math.max(.2, Math.min(1, S.crosshairOpacity == null ? 1 : S.crosshairOpacity));
    const showDot = S.crosshairDot !== false, outline = S.crosshairOutline !== false;
    const moving = Math.min(1, Math.hypot(p.vx || 0, p.vy || 0) / 230);
    const base = p.sprint ? 13 : (p.stance === 'crouch' ? 6 : p.stance === 'prone' ? 3 : 8);
    const wf = Math.max(.8, Math.min(2.1, .72 + (wp.spread || .04) * 7));
    // Profils de dispersion inspirés des réticules lisibles de GTA VI.
    const weaponGap = type === 'shotgun' ? 1.5 : type === 'smg' ? 1.08 : type === 'rifle' ? .84 : (p.cur === 'special_batteuse' ? 1.18 : 1);
    let tgt = (base + moving * 5 + Math.min(5, (p.kflash || 0) * 2.2)) * wf * weaponGap;
    if ((p.flash || 0) > 0) tgt += 3.5 * wf;
    chFx.gap += (tgt - chFx.gap) * Math.min(1, dt * 16);
    const gap = chFx.gap * sc;
    const OUT = 'rgba(0,0,0,.8)', MAIN = S.crosshairColor || 'rgba(238,247,243,.97)', ACC = '#ffc55e';
    const stroke = (build, w, color, alpha) => {
      const A = (alpha == null ? 1 : alpha) * al;
      g.globalAlpha = A;
      if (outline) { g.lineWidth = w + 2.4; g.strokeStyle = OUT; build(); g.stroke(); }
      g.lineWidth = w; g.strokeStyle = color || MAIN; build(); g.stroke();
      g.globalAlpha = 1;
    };
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    const lines = (len, w, gp, noBottom) => stroke(() => {
      g.beginPath();
      g.moveTo(hx - gp - len, hy); g.lineTo(hx - gp, hy);
      g.moveTo(hx + gp, hy); g.lineTo(hx + gp + len, hy);
      g.moveTo(hx, hy - gp - len); g.lineTo(hx, hy - gp);
      if (!noBottom) { g.moveTo(hx, hy + gp); g.lineTo(hx, hy + gp + len); }
    }, w);
    if (!style) {
      // Fusils à pompe : deux crochets ouverts et un point central, avec ouverture liée à la dispersion.
      if (type === 'shotgun') {
        const R = (gap * 1.05 + 12 * sc), half = .62;
        stroke(() => {
          g.beginPath();
          for (const side of [-1, 1]) {
            const x = hx + side * R;
            g.moveTo(x - side * 5 * sc, hy - 10 * sc);
            g.lineTo(x, hy - 10 * sc);
            g.lineTo(x, hy + 10 * sc);
            g.lineTo(x - side * 5 * sc, hy + 10 * sc);
          }
        }, 2.2 * th);
        stroke(() => { g.beginPath(); g.arc(hx, hy, 1.8 * sc, 0, TAU); }, 1.5 * th, ACC);
      // Mitraillettes et fusils d'assaut : quatre arcs séparés, tournés de 45°.
      // Leur rayon suit la dispersion, avec une limite pour garder le viseur lisible.
      } else if (type === 'smg' || (type === 'rifle' && p.cur !== 'special_batteuse')) {
        const R = Math.min(34, Math.max(8, 8 + gap * .82)) * sc;
        const arcGap = .22;
        stroke(() => {
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + Math.PI / 4 + arcGap;
            g.arc(hx, hy, R, a, a + Math.PI / 2 - arcGap);
          }
        }, 1.9 * th);
        stroke(() => { g.beginPath(); g.arc(hx,hy,1.8*sc,0,TAU); }, 1.3 * th, ACC);
      // RPG : réticule simple GTA VI, anneau de précision et point central.
      } else if (p.cur === 'special_rpg') {
        const R = Math.max(7, Math.min(20, 7 + gap * .34)) * sc;
        stroke(() => { g.beginPath(); g.arc(hx, hy, R, 0, TAU); }, 1.7 * th);
        stroke(() => { g.beginPath(); g.arc(hx, hy, 1.9 * sc, 0, TAU); }, 1.35 * th, ACC);
      // Batteuse : anneau segmenté renforcé avec repères cardinaux, adapté au tir soutenu.
      } else if (p.cur === 'special_batteuse') {
        const d = gap + 2.5 * sc, len = 7 * sc;
        stroke(() => {
          g.beginPath();
          g.moveTo(hx - d - len, hy); g.lineTo(hx - d, hy);
          g.moveTo(hx + d, hy); g.lineTo(hx + d + len, hy);
          g.moveTo(hx, hy - d - len); g.lineTo(hx, hy - d);
          g.moveTo(hx, hy + d); g.lineTo(hx, hy + d + len);
        }, 1.65 * th);
      // Batteuse : anneau segmenté renforcé avec repères cardinaux, adapté au tir soutenu.
      } else if (p.cur === 'special_batteuse') {
        const R = gap + 9 * sc;
        stroke(() => {
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + .24;
            g.arc(hx, hy, R, a, a + Math.PI / 2 - .48);
          }
        }, 1.9 * th);
        stroke(() => {
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2;
            g.moveTo(hx + Math.cos(a) * (R + 2 * sc), hy + Math.sin(a) * (R + 2 * sc));
            g.lineTo(hx + Math.cos(a) * (R + 7 * sc), hy + Math.sin(a) * (R + 7 * sc));
          }
        }, 1.8 * th);
      // Comportement d'origine pour les autres familles d'armes.
      } else {
        const len = ({ pistol: 6, smg: 7, rifle: 9, sniper: 15, special: 8 }[type] || 9) * sc;
        const w = (type === 'sniper' ? 1.4 : type === 'pistol' ? 1.7 : 2) * th;
        lines(len, w, type === 'sniper' ? gap + 4 : gap, type === 'smg');
        if (type === 'sniper') stroke(() => { g.beginPath(); g.arc(hx, hy, 4.2 * sc, 0, TAU); }, 1.1 * th, 'rgba(238,247,243,.85)');
      }
    } else {
      const w = 2 * th, L = 9 * sc;
      switch (style) {
        case 'cross': lines(L, w, gap); break;
        case 'gapcross': lines(L * 1.15, w, gap + 5 * sc); break;
        case 'tshape': lines(L, w, gap, true); break;
        case 'dot': break;
        case 'circle': stroke(() => { g.beginPath(); g.arc(hx, hy, gap + 6 * sc, 0, TAU); }, 1.8 * th); break;
        case 'dotring': stroke(() => { g.beginPath(); g.arc(hx, hy, gap * .7 + 7 * sc, 0, TAU); }, 1.4 * th, null, .8); break;
        case 'chevron': {
          const d = gap + 3 * sc, l = 11 * sc;
          stroke(() => { g.beginPath(); g.moveTo(hx - l, hy + d + l * .8); g.lineTo(hx, hy + d); g.lineTo(hx + l, hy + d + l * .8); }, w); break;
        }
        case 'chevrons': {
          const d = gap + 2 * sc, l = 8 * sc;
          stroke(() => { g.beginPath();
            g.moveTo(hx - l, hy + d + l * .8); g.lineTo(hx, hy + d); g.lineTo(hx + l, hy + d + l * .8);
            g.moveTo(hx - l, hy - d - l * .8); g.lineTo(hx, hy - d); g.lineTo(hx + l, hy - d - l * .8); }, w); break;
        }
        case 'diamond': {
          const r = gap + 7 * sc;
          stroke(() => { g.beginPath(); g.moveTo(hx, hy - r); g.lineTo(hx + r, hy); g.lineTo(hx, hy + r); g.lineTo(hx - r, hy); g.closePath(); }, 1.7 * th); break;
        }
        case 'square': {
          const r = gap + 6 * sc;
          stroke(() => { g.beginPath(); g.rect(hx - r, hy - r, r * 2, r * 2); }, 1.7 * th); break;
        }
        case 'brackets': {
          const r = gap + 8 * sc, l = 7 * sc;
          stroke(() => { g.beginPath();
            for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              g.moveTo(hx + sx * r, hy + sy * (r - l)); g.lineTo(hx + sx * r, hy + sy * r); g.lineTo(hx + sx * (r - l), hy + sy * r);
            } }, w); break;
        }
        case 'xcross': {
          const a = gap * .75 + 2 * sc, b = a + 8 * sc;
          stroke(() => { g.beginPath();
            for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.moveTo(hx + sx * a, hy + sy * a); g.lineTo(hx + sx * b, hy + sy * b); } }, w); break;
        }
        case 'triangle': {
          const r = gap + 8 * sc;
          stroke(() => { g.beginPath(); g.moveTo(hx, hy - r); g.lineTo(hx + r * .9, hy + r * .6); g.lineTo(hx - r * .9, hy + r * .6); g.closePath(); }, 1.7 * th); break;
        }
        case 'star': {
          const a = gap * .8 + 3 * sc, b = a + 7 * sc;
          stroke(() => { g.beginPath();
            for (let k = 0; k < 8; k++) { const c = k * Math.PI / 4; g.moveTo(hx + Math.cos(c) * a, hy + Math.sin(c) * a); g.lineTo(hx + Math.cos(c) * (b + (k % 2 ? -2 : 0)), hy + Math.sin(c) * (b + (k % 2 ? -2 : 0))); } }, 1.6 * th); break;
        }
        case 'military': {
          const R = gap + 11 * sc;
          stroke(() => { g.beginPath(); for (let k = 0; k < 4; k++) { const c = k * Math.PI / 2; g.moveTo(hx + Math.cos(c - .65) * R, hy + Math.sin(c - .65) * R); g.arc(hx, hy, R, c - .65, c + .65); } }, 1.8 * th);
          lines(5 * sc, 1.5 * th, R + 3 * sc);
          lines(4 * sc, 1.5 * th, 3 * sc, true); break;
        }
        default: lines(L, w, gap);
      }
    }
    // Point central : liseré sombre puis cœur coloré.
    if (showDot || style === 'dot') {
      const dr = (style === 'dot' ? 2.4 : 1.35) * sc * (.8 + th * .2);
      g.globalAlpha = al;
      if (outline) { g.fillStyle = 'rgba(0,0,0,.85)'; g.beginPath(); g.arc(hx, hy, dr + 1.15, 0, TAU); g.fill(); }
      g.fillStyle = style ? MAIN : ACC; g.beginPath(); g.arc(hx, hy, dr, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }
    // Anneau de rechargement.
    if ((p.rl || 0) > 0) {
      const prog = Math.max(0, Math.min(1, 1 - p.rl / Math.max(.3, wp.rel || 1.5))), R = gap + 26 * sc;
      stroke(() => { g.beginPath(); g.arc(hx, hy, R, 0, TAU); }, 1, 'rgba(238,247,243,.5)', .35);
      stroke(() => { g.beginPath(); g.arc(hx, hy, R, -Math.PI / 2, -Math.PI / 2 + prog * TAU); }, 2.4, ACC);
    }
    // Marqueur de touche (blanc) / d'élimination (rouge, plus grand).
    if ((G.hitT || 0) > 0) {
      const kill = !!G.hitKill, dur = kill ? .5 : .24, a = Math.min(1, G.hitT / dur); G.hitT = Math.max(0, G.hitT - dt);
      const d0 = 5.5 + (1 - a) * (kill ? 7 : 3.5), l = kill ? 8 : 6;
      stroke(() => { g.beginPath();
        g.moveTo(hx - d0 - l, hy - d0 - l); g.lineTo(hx - d0, hy - d0);
        g.moveTo(hx + d0, hy + d0); g.lineTo(hx + d0 + l, hy + d0 + l);
        g.moveTo(hx - d0 - l, hy + d0 + l); g.lineTo(hx - d0, hy + d0);
        g.moveTo(hx + d0, hy - d0); g.lineTo(hx + d0 + l, hy - d0 - l);
      }, kill ? 2.5 : 2, kill ? '#ff4a3d' : '#ffc55e', Math.min(1, a * 1.6));
    }
    g.restore();
  }
  root.ZMCrosshairStyles = CROSSHAIR_STYLES;
  root.ZMReticle = {
    draw(g,p,ctx){ if(g && p && ctx) drawCrosshair(g,p,ctx); },
    resetPreview(){ chFx.gap = 8; chFx.last = 0; }
  };
})(window);
