
(() => {
  'use strict';

  const api = window.__zm;
  if (!api) {
    console.error('[Zone Morte] API du jeu introuvable.');
    return;
  }

  const types = {
    smoke: { label: 'Fumigène', color: '#b7c3c4' },
    flash: { label: 'Flash', color: '#fff2a8' },
    lethal: { label: 'Mortelle', color: '#e65a45' },
    incend: { label: 'Incendiaire', color: '#ff6b35' }
  };

  const keys = Object.keys(types);
  const inventory = { smoke: 2, flash: 1, lethal: 1, incend: 0 };

  const CFG = {
    gravity: 920,
    throwSpeed: 390,
    throwLift: 390,
    bounce: 0.48,
    groundFriction: 0.78,
    wallFriction: 0.82,
    radius: 7,
    fuse: 2.1,
    flashRadius: 360,
    flashDuration: 3,
    smokeDuration: 9,
    smokeRadius: 190,
    fragRadius: 155,
    fragDamage: 155,
    fireRadius: 105,
    fireDamage: 8,
    fireDuration: 6
  };

  let selected = 0;
  let grenades = [];
  let fires = [];
  let clouds = [];
  let blind = 0;
  let last = performance.now();

  const style = document.createElement('style');
  style.textContent = `
    #grenadeHud {
      position:absolute;
      z-index:4;
      left:50%;
      bottom:16px;
      transform:translateX(-50%);
      display:flex;
      gap:6px;
      align-items:center;
      pointer-events:auto;
    }
    #grenadeHud button {
      font:600 16px "IBM Plex Mono",monospace;
      letter-spacing:.02em;
      text-transform:uppercase;
      color:#e7e1d3;
      background:rgba(12,14,15,.88);
      border:1px solid #3b454b;
      padding:7px 10px;
      cursor:pointer;
    }
    #grenadeHud button:hover {
      border-color:#d4a537;
      background:#1a1f22;
    }
    #grenadeLabel {
      min-width:128px;
      text-align:center;
      font-size:11px;
      color:#e7e1d3;
      background:rgba(12,14,15,.82);
      border:1px solid #3b454b;
      padding:7px 8px;
    }
    #grenadeLabel strong { color:#d4a537; }
    @media(max-width:640px) {
      #grenadeHud { bottom:16px; gap:4px; }
      #grenadeHud button { font-size:13px; padding:8px 7px; }
      #grenadeLabel { min-width:90px; font-size:9px; padding:7px 4px; }
    }
  `;
  document.head.appendChild(style);

  const stage = document.getElementById('stage');
  const gameCanvas = document.getElementById('c');

  if (!stage || !gameCanvas) {
    console.error('[Zone Morte] Canvas ou stage introuvable.');
    return;
  }

  const hud = document.createElement('div');
  hud.id = 'grenadeHud';
  hud.innerHTML = `
    <button type="button" id="grenadeCycle">G · TYPE</button>
    <div id="grenadeLabel"></div>
    <button type="button" id="grenadeThrow">LANCER</button>
  `;
  stage.appendChild(hud);

  const overlay = document.createElement('canvas');
  overlay.id = 'grenadeFx';

  Object.assign(overlay.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    zIndex: '2',
    pointerEvents: 'none'
  });

  stage.appendChild(overlay);

  const gx = overlay.getContext('2d');

  function setHud() {
    const key = keys[selected];
    const type = types[key];
    const total = keys.reduce((s, k) => s + inventory[k], 0);

    document.getElementById('grenadeLabel').innerHTML =
      `<strong>${type.label}</strong> · ${inventory[key]} restante${inventory[key] === 1 ? '' : 's'}<br><span style="opacity:.6">${total} au total</span>`;

    document.getElementById('grenadeCycle').style.borderColor = type.color;
  }

  function cycle() {
    for (let i = 1; i <= keys.length; i++) {
      const k = (selected + i) % keys.length;

      if (inventory[keys[k]] > 0) {
        selected = k;
        break;
      }
    }

    setHud();
  }

  function throwGrenade(screenX, screenY) {
    if (api.G.state !== 'play' || api.G.over) return;

    const player = api.ents[0];
    if (!player || !player.alive) return;

    const key = keys[selected];

    if (inventory[key] <= 0) {
      api.grenadeToast('Plus de ' + types[key].label.toLowerCase());
      return;
    }

    inventory[key]--;
    setHud();
    // Animation purement visuelle du bras en vue 3D, sans modifier la trajectoire de jeu.
    if (window.ZM3D && window.ZM3D.on && typeof window.ZM3D.playGrenadeThrow === 'function') window.ZM3D.playGrenadeThrow(key);

    const rect = gameCanvas.getBoundingClientRect();

    let sx = screenX == null ? rect.width * .72 : screenX;
    let sy = screenY == null ? rect.height * .5 : screenY;
    if (screenX == null && window.ZM3D && window.ZM3D.on) { sx = rect.width / 2 + Math.cos(player.a) * 100; sy = rect.height / 2 + Math.sin(player.a) * 100; }

    const angle = Math.atan2(
      sy - rect.height / 2,
      sx - rect.width / 2
    );

    const speed = CFG.throwSpeed, p3 = !!(window.ZM3D && window.ZM3D.on), pt = p3 ? (window.ZM3D.pitch || 0) : 0;

    grenades.push({
      type: key,
      x: player.x,
      y: player.y,
      z: p3 ? 36 : 8,
      vz: p3 ? -(CFG.throwLift * .88 + speed * Math.tan(pt) * .9) : -CFG.throwLift,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      t: 0,
      fuse: CFG.fuse,
      owner: player,
      lv: player.lv || 0,
      bi: player.bi,
      grounded: false,
      dead: false
    });
  }

  document.getElementById('grenadeCycle').addEventListener('click', cycle);
  document.getElementById('grenadeThrow').addEventListener('click', () => throwGrenade());

  window.addEventListener('zone-morte-grenade', e => {
    if (e.detail) throwGrenade(e.detail.x, e.detail.y);
  });

  window.addEventListener('keydown', e => {
    if (api.G.state !== 'play' || e.repeat) return;
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA') return;
    if (window.ZM3D && window.ZM3D.on) {
      if (e.code === 'KeyG') throwGrenade();
      else if (e.code === 'KeyV') cycle();
    } else if (e.code === 'KeyG') {
      cycle();
    }
  });

  setHud();

  function botThrow(bot, tgt, type, rank) {
    if (api.G.state !== 'play' || api.G.over || !bot.alive || !types[type]) return false;
    let tx = tgt.x, ty = tgt.y;
    if (type === 'smoke') { tx = bot.x + (tgt.x - bot.x) * .4; ty = bot.y + (tgt.y - bot.y) * .4; }
    const err = Math.max(4, 36 - (rank || 0) * 6);
    tx += (Math.random() - .5) * 2 * err; ty += (Math.random() - .5) * 2 * err;
    const dx = tx - bot.x, dy = ty - bot.y, dist = Math.hypot(dx, dy);
    if (dist < 70 || !clearPath({ x: bot.x, y: bot.y, lv: bot.lv }, { x: tx, y: ty, lv: bot.lv })) return false;
    const T = Math.min(1.25, Math.max(.45, dist / 330)), z0 = 36, k = 1.08;
    grenades.push({ type, x: bot.x, y: bot.y, z: z0, vz: (z0 - .5 * CFG.gravity * T * T) / T, vx: dx / T * k, vy: dy / T * k, t: 0, fuse: Math.max(CFG.fuse, T + .3), owner: bot, lv: bot.lv || 0, bi: bot.bi, grounded: false, dead: false });
    return true;
  }

  function getObstacles() {
    return Array.isArray(api.obs) ? api.obs : [];
  }

  const objHeight = o => o.door ? 78 : (o.bi === undefined && o.w > 40 && o.h > 40) ? 58 : 88;

  function obstacleAt(x, y, g) {
    const obs = getObstacles();

    return obs.find(o => {
      if (!o || o.dead || o.open) return false;
      if ((o.lv || 0) !== (g.lv || 0)) return false;

      const w = o.w || o.width || 0;
      const h = o.h || o.height || 0;

      return (
        x + CFG.radius > o.x &&
        x - CFG.radius < o.x + w &&
        y + CFG.radius > o.y &&
        y - CFG.radius < o.y + h
      );
    });
  }

  function clearPath(a, b) {
    const obs = getObstacles();

    if (!obs.length) return true;

    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12);

    for (let i = 1; i < steps; i++) {
      const x = a.x + (b.x - a.x) * i / steps;
      const y = a.y + (b.y - a.y) * i / steps;

      if (obs.some(o =>
        o &&
        !o.dead &&
        !o.open &&
        (o.lv || 0) === (a.lv || 0) &&
        x >= o.x &&
        x <= o.x + (o.w || o.width || 0) &&
        y >= o.y &&
        y <= o.y + (o.h || o.height || 0)
      )) {
        return false;
      }
    }

    return true;
  }

  window.grenadeSmokeBlocks = (a, b) => {
    return clouds.some(c => {
      if (c.type !== 'smoke' || c.life <= 0) return false;
      if ((c.lv || 0) !== (a.lv || 0)) return false;

      const mx = (a.x + b.x) * .5;
      const my = (a.y + b.y) * .5;

      return Math.hypot(c.x - mx, c.y - my) < c.r * .85;
    });
  };

  // Intensité de fumée réellement ressentie par une entité (0 à 1).
  window.grenadeSmokeIntensity = e => {
    if (!e) return 0;
    let intensity = 0;
    for (const c of clouds) {
      if (c.type !== 'smoke' || c.life <= 0 || (c.lv || 0) !== (e.lv || 0)) continue;
      const d = Math.hypot(e.x - c.x, e.y - c.y);
      if (d < c.r) intensity = Math.max(intensity, Math.pow(1 - d / c.r, .72));
    }
    return intensity;
  };
  window.grenadeSmokeContains = e => window.grenadeSmokeIntensity(e) > .08;

  // Direction d'évasion pour les bots : flammes actives et grenade incendiaire en approche.
  window.grenadeDangerVector = e => {
    if (!e) return null;
    let vx = 0, vy = 0, weight = 0;
    const addDanger = (x, y, radius, strength) => {
      const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < radius) { const w = strength * (1 - d / radius); vx += dx / d * w; vy += dy / d * w; weight += w; }
    };
    for (const f of fires) if ((f.lv || 0) === (e.lv || 0)) addDanger(f.x, f.y, f.r + 65, 1.4);
    for (const g of grenades) if (!g.dead && g.type === 'incend' && (g.lv || 0) === (e.lv || 0)) addDanger(g.x, g.y, 145, 1.8);
    return weight > 0 ? { x: vx, y: vy, strength: weight } : null;
  };

  function addParticles(g, color, count = 18) {
    if (!api.grenadeGetParts) return;

    const parts = api.grenadeGetParts();

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 180;

      parts.push({
        x: g.x,
        y: g.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: .35 + Math.random() * .5,
        col: color
      });
    }
  }

  function damageNearby(g, radius, damage) {
    for (const e of api.ents) {
      if (!e || !e.alive) continue;
      if ((e.lv || 0) !== (g.lv || 0)) continue;

      if (e.lv && e.bi !== g.bi) continue;

      const d = Math.hypot(e.x - g.x, e.y - g.y);

      if (d >= radius || !clearPath(g, e)) continue;

      const amount = damage * (1 - d / radius);

      if (amount > 0) {
        api.grenadeHurt(e, amount, g.owner);
      }
    }
  }

  function detonate(g) {
    if (g.dead) return;
    g.dead = true;

    const type = types[g.type];

    addParticles(g, type.color, 24);

    if (g.type === 'incend') {
      fires.push({
        x: g.x,
        y: g.y,
        r: CFG.fireRadius,
        life: CFG.fireDuration,
        max: CFG.fireDuration,
        tick: 0,
        lv: g.lv,
        bi: g.bi,
        owner: g.owner
      });

      api.grenadeToast('Incendiaire !');
      return;
    }

    if (g.type === 'smoke') {
      clouds.push({
        type: 'smoke',
        x: g.x,
        y: g.y,
        r: 15,
        maxR: CFG.smokeRadius,
        life: CFG.smokeDuration,
        max: CFG.smokeDuration,
        lv: g.lv
      });

      api.grenadeToast('Fumigène !');
      return;
    }

    if (g.type === 'flash') {
      for (const e of api.ents) {
        if (!e || !e.alive) continue;
        if ((e.lv || 0) !== g.lv) continue;

        const d = Math.hypot(e.x - g.x, e.y - g.y);

        if (d > CFG.flashRadius || !clearPath(g, e)) continue;

        const duration = CFG.flashDuration * (1 - d / (CFG.flashRadius * 1.25));

        if (e.bot) {
          e.blind = Math.max(e.blind || 0, duration);
          e.tgt = null;
        }

        if (e === api.ents[0]) {
          blind = Math.max(blind, duration);
        }
      }

      api.grenadeToast('Flash !');
      return;
    }

    if (g.type === 'lethal') {
      damageNearby(g, CFG.fragRadius, CFG.fragDamage);
      api.grenadeToast('Grenade mortelle !');
    }
  }

  function impact(g) {
    if (g.type === 'lethal' || g.type === 'incend') {
      detonate(g);
      return;
    }

    g.vz = Math.abs(g.vz) * CFG.bounce;

    if (g.vz < 75) {
      g.vz = 0;
      g.grounded = true;
    }

    g.vx *= CFG.groundFriction;
    g.vy *= CFG.groundFriction;
  }

  function updateGrenade(g, dt) {
    g.t += dt;

    const oldX = g.x;
    const oldY = g.y;

    g.vz += CFG.gravity * dt;
    g.z -= g.vz * dt;
    { const dr = Math.max(0, 1 - .2 * dt); g.vx *= dr; g.vy *= dr; }
    if (g.z > 88 && g.vz < 0) { const bs = api.blds; if (bs && bs.some(bb => g.x > bb.x && g.x < bb.x + bb.w && g.y > bb.y && g.y < bb.y + bb.h)) { g.z = 88; g.vz = Math.abs(g.vz) * .3; } }

    g.x += g.vx * dt;
    g.y += g.vy * dt;

    let hit = obstacleAt(g.x, g.y, g);
    if (hit && g.z > objHeight(hit)) hit = null;

    if (hit) {
      if (g.type === 'lethal' || g.type === 'incend') {
        detonate(g);
        return;
      }

      const dx = g.x - oldX;
      const dy = g.y - oldY;

      const hw = hit.w || hit.width || 0, fromX = oldX + CFG.radius <= hit.x || oldX - CFG.radius >= hit.x + hw;
      if (fromX) g.vx = -g.vx * CFG.bounce; else g.vy = -g.vy * CFG.bounce;

      g.x = oldX;
      g.y = oldY;

      g.vx *= CFG.wallFriction;
      g.vy *= CFG.wallFriction;
    }

    if (g.z <= 0) {
      g.z = 0;

      if (!g.grounded || Math.abs(g.vz) > 40) {
        impact(g);
      } else {
        g.vz = 0;
        g.vx *= Math.pow(CFG.groundFriction, dt * 60);
        g.vy *= Math.pow(CFG.groundFriction, dt * 60);
      }
    }

    if (g.t >= g.fuse) {
      detonate(g);
    }
  }

  function updateEffects(dt) {
    blind = Math.max(0, blind - dt);

    for (const c of clouds) {
      c.life -= dt;

      const progress = 1 - c.life / c.max;
      c.r = Math.min(c.maxR, 15 + progress * c.maxR * 1.5); c.pulse = (c.pulse || 0) + dt;
    }

    clouds = clouds.filter(c => c.life > 0);

    for (const f of fires) {
      f.life -= dt;
      f.tick -= dt;

      if (f.tick <= 0) {
        f.tick = .5;

        for (const e of api.ents) {
          if (!e || !e.alive) continue;
          if ((e.lv || 0) !== f.lv) continue;
          if (e.lv && e.bi !== f.bi) continue;

          if (Math.hypot(e.x - f.x, e.y - f.y) < f.r) {
            api.grenadeHurt(e, CFG.fireDamage, f.owner);
          }
        }
      }
    }

    fires = fires.filter(f => f.life > 0);

    for (const e of api.ents) {
      if (e && e.blind > 0) {
        e.blind = Math.max(0, e.blind - dt);
        e.tgt = null;
      }
    }

    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];

      updateGrenade(g, dt);

      if (g.dead) grenades.splice(i, 1);
    }
  }

  function draw(now) {
    const rect = gameCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (
      overlay.width !== Math.round(rect.width * dpr) ||
      overlay.height !== Math.round(rect.height * dpr)
    ) {
      overlay.width = Math.round(rect.width * dpr);
      overlay.height = Math.round(rect.height * dpr);
    }

    gx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gx.clearRect(0, 0, rect.width, rect.height);

    const player = api.ents[0];
    if (!player) return;

    const camX = player.x - rect.width / 2;
    const camY = player.y - rect.height / 2;

    for (const c of clouds) {
      const fade = Math.min(1, c.life, (c.max - c.life + 1) / 1.2);
      const x = c.x - camX, y = c.y - camY, pulse = Math.sin((c.pulse || 0) * 1.4) * 5;
      const grad = gx.createRadialGradient(x, y, c.r * .08, x, y, c.r + pulse);
      grad.addColorStop(0, 'rgba(205,214,211,.48)');
      grad.addColorStop(.48, 'rgba(155,169,168,.32)');
      grad.addColorStop(1, 'rgba(115,132,133,0)');
      gx.globalAlpha = .78 * fade; gx.fillStyle = grad;
      gx.beginPath(); gx.arc(x, y, c.r + pulse, 0, Math.PI * 2); gx.fill();
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7 + (c.pulse || 0) * .08;
        const rr = c.r * (.25 + .16 * (i % 3));
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * .72;
        const puff = c.r * (.28 + .07 * (i % 2));
        gx.globalAlpha = .12 * fade; gx.fillStyle = i % 2 ? '#d5dcda' : '#879696';
        gx.beginPath(); gx.ellipse(px, py, puff, puff * .72, a * .2, 0, Math.PI * 2); gx.fill();
      }
    }

    for (const f of fires) {
      const fade = Math.min(1, f.life, (f.max - f.life + .6) / .6);
      const flicker = .9 + Math.sin(now / 90 + f.x) * .1;

      gx.globalAlpha = .30 * fade;
      gx.fillStyle = '#ff6b35';
      gx.beginPath();
      gx.arc(f.x - camX, f.y - camY, f.r * flicker, 0, Math.PI * 2);
      gx.fill();

      gx.globalAlpha = .35 * fade;
      gx.fillStyle = '#ffb36b';
      gx.beginPath();
      gx.arc(f.x - camX, f.y - camY, f.r * .55 * flicker, 0, Math.PI * 2);
      gx.fill();
    }

    // Voile respiratoire : la vision se trouble progressivement en entrant dans le nuage,
    // avec un maximum au cœur de la fumée. L'effet reste fixé à l'écran comme une vraie gêne visuelle.
    const smokeLevel = window.grenadeSmokeIntensity ? window.grenadeSmokeIntensity(player) : 0;
    if (smokeLevel > .015 && api.G.state === 'play') {
      const pulse = .94 + Math.sin(now / 310) * .06;
      const alpha = Math.min(.78, (.08 + smokeLevel * .66) * pulse);
      const haze = gx.createRadialGradient(rect.width * .5, rect.height * .5, Math.min(rect.width, rect.height) * .06,
        rect.width * .5, rect.height * .5, Math.max(rect.width, rect.height) * .78);
      haze.addColorStop(0, `rgba(204,214,211,${alpha})`);
      haze.addColorStop(.42, `rgba(157,171,170,${alpha * .78})`);
      haze.addColorStop(1, `rgba(111,128,130,${alpha * .35})`);
      gx.globalAlpha = 1; gx.fillStyle = haze; gx.fillRect(0, 0, rect.width, rect.height);
      // Volutes floues qui traversent l'écran, plus denses au centre du nuage.
      for (let i = 0; i < 10; i++) {
        const phase = now * (.00012 + i * .000006) + i * 2.17;
        const px = rect.width * (.5 + Math.sin(phase) * (.18 + smokeLevel * .12));
        const py = rect.height * (.5 + Math.cos(phase * .83) * (.18 + smokeLevel * .1));
        const radius = Math.min(rect.width, rect.height) * (.09 + (i % 4) * .035);
        gx.globalAlpha = alpha * (.12 + smokeLevel * .16);
        gx.fillStyle = i % 2 ? '#e1e6e2' : '#9daead';
        gx.beginPath(); gx.ellipse(px, py, radius * 1.35, radius * .7, phase, 0, Math.PI * 2); gx.fill();
      }
      gx.globalAlpha = 1;
    }

    for (const g of grenades) {
      const sx = g.x - camX;
      const sy = g.y - camY;
      const height = Math.max(0, g.z);

      gx.fillStyle = 'rgba(0,0,0,.4)';
      gx.beginPath();
      gx.ellipse(sx, sy + 4, 7, 4, 0, 0, Math.PI * 2);
      gx.fill();

      gx.fillStyle = types[g.type].color;
      gx.beginPath();
      gx.arc(sx, sy - height, 5, 0, Math.PI * 2);
      gx.fill();

      gx.strokeStyle = '#0c0e0f';
      gx.lineWidth = 1.5;
      gx.stroke();
    }

    if (blind > 0 && api.G.state === 'play') {
      gx.globalAlpha = Math.min(.95, blind / CFG.flashDuration);
      gx.fillStyle = '#fff';
      gx.fillRect(0, 0, rect.width, rect.height);
    }

    gx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;

    if (api.G.state === 'play' && !api.G.over) {
      updateEffects(dt);
    }

    hud.style.display = api.G.state === 'play' ? 'flex' : 'none';

    draw(now);
    requestAnimationFrame(loop);
  }

  window.zmGrenades = {
    botThrow,
    add(type, n) {
      if (inventory[type] === undefined) return;

      inventory[type] += n || 1;

      const i = keys.indexOf(type);
      if (inventory[keys[selected]] <= 0 && i >= 0) selected = i;

      setHud();
    }
  };

  window.ZoneMorteGrenades = {
    get grenades() { return grenades; },
    get fires() { return fires; },
    get clouds() { return clouds; },
    config: CFG
  };

  requestAnimationFrame(loop);
})();
