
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

  if (!stage) {
    console.error('[Zone Morte] Stage introuvable.');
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

  // Calques d'effets plein écran (DOM, aucun canvas 2D) : éblouissement du flash
  // et voile de fumée quand on se trouve au cœur d'un nuage.
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;background:#fff;opacity:0';
  const hazeEl = document.createElement('div');
  hazeEl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(204,214,211,.85) 6%,rgba(157,171,170,.7) 42%,rgba(111,128,130,.35) 100%)';
  stage.appendChild(hazeEl);
  stage.appendChild(flashEl);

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

    const rect = stage.getBoundingClientRect();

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

  // Aucun canvas 2D : les effets plein ecran sont des calques DOM, le rendu du
  // monde (fumigene, feu, explosions, projectiles) est entierement pris en charge
  // par le moteur 3D WebGL via ZoneMorteGrenades.
  function draw(now) {
    const play = api.G.state === 'play';
    flashEl.style.opacity = (play && blind > 0) ? Math.min(.95, blind / CFG.flashDuration).toFixed(3) : '0';
    const player = api.ents && api.ents[0];
    const smokeLevel = (play && player && window.grenadeSmokeIntensity) ? window.grenadeSmokeIntensity(player) : 0;
    hazeEl.style.opacity = smokeLevel > .015 ? Math.min(.78, (.08 + smokeLevel * .66) * (.94 + Math.sin(now / 310) * .06)).toFixed(3) : '0';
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
    get blasts() { return blasts; },
    spawnBlastEffect,
    throwBot,
    config: CFG
  };
  window.zmGrenades = window.zmGrenades || {};
  window.zmGrenades.botThrow = botThrow;

  requestAnimationFrame(loop);
})();
