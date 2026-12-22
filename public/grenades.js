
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
  let replayGrenades = null;
  let nextGrenadeId = 1;
  let fires = [];
  let clouds = [];
  let blasts = [];
  let blind = 0;

  // Effet d'explosion partagé : anneau lumineux, flash central, fumée et braises.
  function spawnBlastEffect(x, y, scale = 1, kind = 'fragmentation') {
    blasts.push({ x, y, scale, kind, age: 0, life: kind === 'rocket' ? 1.15 : .92 });
    if (blasts.length > 12) blasts.shift();
    if (api.grenadeGetParts) {
      const parts = api.grenadeGetParts();
      const count = Math.round((kind === 'rocket' ? 46 : 32) * Math.min(1.5, scale));
      for (let i = 0; i < count && parts.length < 650; i++) {
        const a = Math.random() * Math.PI * 2, speed = 55 + Math.random() * (kind === 'rocket' ? 260 : 205);
        parts.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          z: 2 + Math.random() * 12, vz: 25 + Math.random() * 105,
          r: 2 + Math.random() * 4, gr: 12 + Math.random() * 18,
          life: .45 + Math.random() * .65, maxLife: 1.1, a0: .85,
          col: Math.random() < .55 ? '#ffb34e' : '#d9d2c2' });
      }
    }
  }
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
    @media(pointer:coarse) {
      body.touch #grenadeHud { left:12px!important;right:auto!important;bottom:calc(104px + env(safe-area-inset-bottom))!important;transform:none!important;gap:6px;z-index:12; }
      body.touch #grenadeHud button { width:46px;height:46px;padding:0!important;display:grid;place-items:center;border-radius:14px;font-size:0!important;border:1px solid #82949a;background:rgba(13,20,24,.9);box-shadow:0 3px 12px #0008; }
      body.touch #grenadeCycle::before { content:"⟳";font:900 29px/1 system-ui,sans-serif;color:#f3d17a; }
      body.touch #grenadeThrow { border-color:#c49b43;background:rgba(112,77,29,.92); }
      body.touch #grenadeThrow::before { content:"💣";font:25px/1 system-ui,sans-serif; }
      body.touch #grenadeLabel { min-width:78px;max-width:92px;padding:6px 5px;font-size:9px;line-height:1.35;border-radius:8px; }
    }
    @media(max-height:560px) and (pointer:coarse) {
      body.touch #grenadeHud { left:8px!important;bottom:calc(66px + env(safe-area-inset-bottom))!important; }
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
    <button type="button" id="grenadeCycle" aria-label="Changer de grenade" title="Changer de grenade">G · CHANGER</button>
    <div id="grenadeLabel" aria-live="polite"></div>
    <button type="button" id="grenadeThrow" aria-label="Lancer la grenade" title="Lancer la grenade">C · LANCER</button>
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
    // Déclenche le geste de lancer 3D : flash en lancer bas court, autres en geste ample bas.
    window.__zmGrenadeThrowAnim = { type: key, start: performance.now() };

    const rect = gameCanvas.getBoundingClientRect();

    let sx = screenX == null ? rect.width * .72 : screenX;
    let sy = screenY == null ? rect.height * .5 : screenY;
    if (screenX == null && window.ZM3D && window.ZM3D.on) { sx = rect.width / 2 + Math.cos(player.a) * 100; sy = rect.height / 2 + Math.sin(player.a) * 100; }

    const angle = Math.atan2(
      sy - rect.height / 2,
      sx - rect.width / 2
    );

    const speed = CFG.throwSpeed;

    // Sur les toits, on dégage le lancer du bord/muret proche du joueur
    // et on conserve son étage et son bâtiment pour les collisions.
    const launchOffset = player.lv === 2 ? 26 : 12;
    const launchX = player.x + Math.cos(player.a || 0) * launchOffset;
    const launchY = player.y + Math.sin(player.a || 0) * launchOffset;
    grenades.push({
      id: nextGrenadeId++,
      type: key,
      x: launchX,
      y: launchY,
      z: player.lv === 2 ? 22 : 12,
      vz: -CFG.throwLift,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      t: 0,
      collisionGrace: player.lv === 2 ? .24 : .10,
      fuse: CFG.fuse,
      owner: player,
      lv: player.lv || 0,
      bi: player.bi,
      grounded: false,
      dead: false
    });
  }

  function throwBot(bot, target, skill) {
    if (!bot || !bot.bot || !bot.alive || !target || !target.alive || api.G.state !== 'play') return false;
    const rank = Math.max(0, Math.min(5, skill | 0));
    if (rank < 1) return false;
    const bag = bot._zmGrenades || (bot._zmGrenades = { lethal: 1 + (rank >= 4 ? 1 : 0), flash: rank >= 2 ? 1 : 0, smoke: rank >= 3 ? 1 : 0, incend: rank >= 4 ? 1 : 0 });
    const distance = Math.hypot(target.x - bot.x, target.y - bot.y);
    let type = null;
    if (rank >= 3 && bot.hp < bot.mhp * .42 && bag.smoke > 0) type = 'smoke';
    else if (rank >= 4 && distance < 190 && bag.incend > 0) type = 'incend';
    else if (rank >= 2 && distance > 125 && bag.flash > 0 && Math.random() < .58) type = 'flash';
    else if (bag.lethal > 0) type = 'lethal';
    else if (bag.flash > 0) type = 'flash';
    else if (bag.smoke > 0) type = 'smoke';
    else if (bag.incend > 0) type = 'incend';
    if (!type) return false;
    const lead = Math.min(.28, distance / 900);
    const tx = target.x + (target.vx || 0) * lead, ty = target.y + (target.vy || 0) * lead;
    const angle = Math.atan2(ty - bot.y, tx - bot.x) + (Math.random() - .5) * (rank >= 4 ? .10 : .24);
    bag[type]--;
    grenades.push({ id: nextGrenadeId++, type, x: bot.x, y: bot.y, z: 8, vz: -CFG.throwLift * (rank >= 4 ? 1.08 : 1),
      vx: Math.cos(angle) * CFG.throwSpeed * (rank >= 3 ? 1.04 : .94),
      vy: Math.sin(angle) * CFG.throwSpeed * (rank >= 3 ? 1.04 : .94),
      t: 0, fuse: CFG.fuse, owner: bot, lv: bot.lv || 0, bi: bot.bi, grounded: false, dead: false });
    bot.grenadeUsed = type;
    return true;
  }

  document.getElementById('grenadeCycle').addEventListener('click', cycle);
  document.getElementById('grenadeThrow').addEventListener('click', () => throwGrenade());

  // --- Touches : G change de grenade, C lance la grenade -------------------
  // Le module n'ecoutait que les boutons du HUD ; sans ces ecouteurs, le
  // clavier ne faisait rien du tout.
  const keyToken = e => (e.key && e.key.length === 1 ? e.key.toLowerCase() : 'code:' + e.code);
  const binds = () => {
    const kb = (api.SETTINGS && api.SETTINGS.keybinds) || {};
    return { throw: kb.grenade || 'c', cycle: kb.grenadeCycle || 'g' };
  };
  // Les libelles du HUD suivent les touches reellement configurees.
  function setHudKeys() {
    const b = binds();
    const label = k => (k.indexOf('code:') === 0 ? k.slice(5) : k).toUpperCase();
    const c = document.getElementById('grenadeCycle'), t = document.getElementById('grenadeThrow');
    if (c) c.textContent = label(b.cycle) + ' · CHANGER';
    if (t) t.textContent = label(b.throw) + ' · LANCER';
  }
  window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!api.G || api.G.state !== 'play' || api.G.over) return;
    const b = binds(), tok = keyToken(e);
    if (tok === b.cycle) { e.preventDefault(); cycle(); }
    else if (tok === b.throw) { e.preventDefault(); throwGrenade(); }
  });
  window.addEventListener('zone-morte-grenade-bind', setHudKeys);
  window.addEventListener('zone-morte-grenade-cycle', cycle);

  window.addEventListener('zone-morte-grenade', e => {
    if (e.detail) throwGrenade(e.detail.x, e.detail.y);
  });

  setHud();
  setHudKeys();

  function getObstacles() {
    return Array.isArray(api.obs) ? api.obs : [];
  }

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
        api.grenadeHurt(e, amount, g.owner, null, 'grenade');
      }
    }
  }

  function detonate(g) {
    if (g.dead) return;
    g.dead = true;

    const type = types[g.type];

    addParticles(g, type.color, 24);

    if (g.type === 'incend') {
      // Petit flash initial puis nappe de flammes animées qui persiste au sol.
      spawnBlastEffect(g.x, g.y, .62, 'incendiary');
      fires.push({
        x: g.x,
        y: g.y,
        r: CFG.fireRadius,
        life: CFG.fireDuration,
        max: CFG.fireDuration,
        tick: 0,
        pulse: Math.random() * 6.28,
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
      spawnBlastEffect(g.x, g.y, 1, 'fragmentation');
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

    g.x += g.vx * dt;
    g.y += g.vy * dt;

    // Laisse la grenade quitter le bord/muret au début du lancer.
    const hit = g.t >= (g.collisionGrace || 0) ? obstacleAt(g.x, g.y, g) : null;

    if (hit) {
      if (g.type === 'lethal' || g.type === 'incend') {
        detonate(g);
        return;
      }

      const dx = g.x - oldX;
      const dy = g.y - oldY;

      if (Math.abs(dx) > Math.abs(dy)) {
        g.vx = -g.vx * CFG.bounce;
      } else {
        g.vy = -g.vy * CFG.bounce;
      }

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

    for (const b of blasts) b.age += dt;
    blasts = blasts.filter(b => b.age < b.life);

    for (const f of fires) {
      f.life -= dt;
      f.tick -= dt;
      f.pulse = (f.pulse || 0) + dt * 5;

      if (f.tick <= 0) {
        f.tick = .5;

        for (const e of api.ents) {
          if (!e || !e.alive) continue;
          if ((e.lv || 0) !== f.lv) continue;
          if (e.lv && e.bi !== f.bi) continue;

          if (Math.hypot(e.x - f.x, e.y - f.y) < f.r) {
            api.grenadeHurt(e, CFG.fireDamage, f.owner, null, 'grenade');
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

  // Rectangle du canvas mis en cache : getBoundingClientRect() force un recalcul de mise en page,
  // il n'est donc relu que sur resize / orientation ou toutes les 500 ms.
  let cachedRect = null, rectAt = 0, overlayDirty = true;
  const refreshRect = () => { cachedRect = gameCanvas.getBoundingClientRect(); rectAt = performance.now(); };
  addEventListener('resize', () => { cachedRect = null; });
  addEventListener('orientationchange', () => { cachedRect = null; });
  function draw(now) {
    // Rien à dessiner (menus, ou aucune grenade / fumée / feu / explosion) : on efface une seule fois et on sort.
    const hasFx = api.G.state === 'play' && (grenades.length || fires.length || clouds.length || blasts.length || blind > 0 || replayGrenades);
    if (!hasFx) {
      if (overlayDirty) { gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, overlay.width, overlay.height); overlayDirty = false; }
      return;
    }
    overlayDirty = true;
    if (!cachedRect || now - rectAt > 500) refreshRect();
    const rect = cachedRect;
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

    // Détonations : onde de choc et flash qui s'agrandissent puis s'éteignent.
    for (const b of blasts) {
      const t = Math.min(1, b.age / b.life), x = b.x - camX, y = b.y - camY;
      const radius = (b.kind === 'rocket' ? 118 : 88) * b.scale * (0.25 + t * 1.1);
      gx.save();
      gx.globalAlpha = (1 - t) * .72;
      gx.strokeStyle = b.kind === 'incendiary' ? '#ff9a42' : '#ffd28a';
      gx.lineWidth = Math.max(1.5, 9 * (1 - t));
      gx.beginPath(); gx.arc(x, y, radius, 0, Math.PI * 2); gx.stroke();
      const glow = gx.createRadialGradient(x, y, 1, x, y, radius * .82);
      glow.addColorStop(0, 'rgba(255,244,204,.88)');
      glow.addColorStop(.18, 'rgba(255,174,75,.62)');
      glow.addColorStop(.55, 'rgba(220,78,32,.24)');
      glow.addColorStop(1, 'rgba(65,49,42,0)');
      gx.globalAlpha = (1 - t) * .82; gx.fillStyle = glow;
      gx.beginPath(); gx.arc(x, y, radius * .82, 0, Math.PI * 2); gx.fill();
      gx.restore();
    }

    // Flammes du cocktail incendiaire : plusieurs langues irrégulières, cœur jaune et lueur au sol.
    for (const f of fires) {
      const fade = Math.min(1, f.life, (f.max - f.life + .6) / .6);
      const flicker = .9 + Math.sin(now / 90 + f.x) * .1;
      const x = f.x - camX, y = f.y - camY, pulse = f.pulse || 0;
      const radius = f.r * flicker;
      const glow = gx.createRadialGradient(x, y, radius * .06, x, y, radius * 1.18);
      glow.addColorStop(0, 'rgba(255,224,112,.58)');
      glow.addColorStop(.28, 'rgba(255,112,35,.38)');
      glow.addColorStop(.72, 'rgba(190,48,20,.17)');
      glow.addColorStop(1, 'rgba(70,28,18,0)');
      gx.globalAlpha = fade; gx.fillStyle = glow;
      gx.beginPath(); gx.arc(x, y, radius * 1.18, 0, Math.PI * 2); gx.fill();
      for (let i = 0; i < 13; i++) {
        const a = i * Math.PI * 2 / 13 + pulse * .13;
        const rr = radius * (.18 + .52 * ((i * 7 % 11) / 11));
        const fx = x + Math.cos(a) * rr, fy = y + Math.sin(a) * rr * .68;
        const height = radius * (.20 + .18 * (.5 + .5 * Math.sin(pulse * 1.8 + i * 2.4)));
        const width = Math.max(3, radius * .095);
        const flame = gx.createLinearGradient(fx, fy + height, fx, fy - height);
        flame.addColorStop(0, 'rgba(255,65,20,0)');
        flame.addColorStop(.35, 'rgba(255,91,24,.82)');
        flame.addColorStop(.72, 'rgba(255,190,54,.92)');
        flame.addColorStop(1, 'rgba(255,239,160,0)');
        gx.globalAlpha = fade * (.48 + .32 * Math.sin(pulse + i));
        gx.fillStyle = flame; gx.beginPath();
        gx.ellipse(fx, fy, width, height, a, 0, Math.PI * 2); gx.fill();
      }
      gx.globalAlpha = fade * .48;
      gx.fillStyle = '#ffbd55'; gx.beginPath(); gx.arc(x, y, radius * .19, 0, Math.PI * 2); gx.fill();
    }
    gx.globalAlpha = 1;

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

      const gy = sy - height, spin = g.t * 8;
      gx.save(); gx.translate(sx, gy); gx.rotate(spin);
      if (g.type === 'incend') {
        // Silhouette de bouteille de jeu, non réaliste.
        gx.fillStyle = '#294d45'; gx.strokeStyle = '#101b19'; gx.lineWidth = 1.5;
        gx.beginPath(); gx.roundRect(-4.5,-5,9,12,2); gx.fill(); gx.stroke();
        gx.fillStyle = '#527b62'; gx.fillRect(-3.2,-4,6.4,9);
        gx.fillStyle = '#c7c1ad'; gx.fillRect(-2, -8, 4, 3);
        gx.fillStyle = '#ff8a32'; gx.beginPath(); gx.moveTo(-1.5,-8); gx.lineTo(0,-14-Math.sin(now/70)*2); gx.lineTo(1.5,-8); gx.fill();
        gx.fillStyle = '#ffe08a'; gx.fillRect(-.6,-11,1.2,3);
      } else if (g.type === 'flash') {
        gx.fillStyle='#dedecf'; gx.strokeStyle='#4b514c'; gx.lineWidth=1.5;
        gx.beginPath(); gx.roundRect(-4,-6,8,12,2); gx.fill(); gx.stroke();
        gx.fillStyle='#d4c78c'; gx.fillRect(-4,-7,8,2);
      } else if (g.type === 'smoke') {
        gx.fillStyle='#9da8aa'; gx.strokeStyle='#3d484b'; gx.lineWidth=1.5;
        gx.beginPath(); gx.roundRect(-4.5,-6,9,12,2); gx.fill(); gx.stroke();
        gx.fillStyle='#626c70'; gx.fillRect(-4.5,-6,9,2);
      } else {
        gx.fillStyle='#566c4c'; gx.strokeStyle='#202820'; gx.lineWidth=1.5;
        gx.beginPath(); gx.roundRect(-4.5,-6,9,12,3); gx.fill(); gx.stroke();
        gx.fillStyle='#303a30'; gx.fillRect(-4.5,-6,9,2);
      }
      gx.restore();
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

    const hudWant = api.G.state === 'play' ? 'flex' : 'none';
    if (hud.style.display !== hudWant) hud.style.display = hudWant;

    draw(now);
    requestAnimationFrame(loop);
  }

  window.zmGrenades = {
    add(type, n) {
      if (inventory[type] === undefined) return;

      inventory[type] += n || 1;

      const i = keys.indexOf(type);
      if (inventory[keys[selected]] <= 0 && i >= 0) selected = i;

      setHud();
    }
  };

  function botThrow(owner, type, target, skill = 0) {
    if (!owner || !owner.bot || !target || !target.alive || !types[type]) return false;
    owner._grenadeStock = owner._grenadeStock || {
      lethal: 1 + Math.floor(skill / 2), flash: skill >= 2 ? 1 : 0,
      smoke: skill >= 3 ? 1 : 0, incend: skill >= 4 ? 1 : 0
    };
    if ((owner._grenadeStock[type] || 0) <= 0) return false;
    const dx = target.x - owner.x, dy = target.y - owner.y;
    const dist = Math.hypot(dx, dy) || 1, angle = Math.atan2(dy, dx);
    owner._grenadeStock[type]--;
    grenades.push({
      id: nextGrenadeId++,
      type, x: owner.x, y: owner.y, z: 8, vz: -CFG.throwLift,
      vx: Math.cos(angle) * CFG.throwSpeed * Math.min(1, dist / 210),
      vy: Math.sin(angle) * CFG.throwSpeed * Math.min(1, dist / 210),
      t: 0, fuse: CFG.fuse, owner, lv: owner.lv || 0, bi: owner.bi,
      grounded: false, dead: false
    });
    return true;
  }
  window.ZoneMorteGrenades = {
    get grenades() { return replayGrenades || grenades; },
    setReplayGrenades(list) { replayGrenades = Array.isArray(list) ? list : null; },
    get fires() { return fires; },
    get clouds() { return clouds; },
    spawnBlastEffect,
    throwBot,
    config: CFG
  };
  window.zmGrenades = window.zmGrenades || {};
  window.zmGrenades.botThrow = botThrow;

  requestAnimationFrame(loop);
})();
