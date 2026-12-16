"use strict";
// Zone Morte — matchmaking, salons entre amis et relais de partie (Socket.IO).
// Le serveur ne simule pas le jeu : il regroupe les joueurs, donne la même graine
// de carte à tout le monde, relaie les positions/tirs/portes/coffres et vérifie
// les dégâts (portée, cadence, plafond) avant de les transmettre à la victime.
const crypto = require("crypto");

const DEFAULT_MAXP = 16;
const PLAYER_CAPS = {
  br: 25, squad: 26, duel: 2, train: 6, ranked: 16, gun: 11, confirmed: 9, "team-deathmatch": 12, "team-gun": 12,
  data: 16, domination: 8, ctf: 16, convoy: 16, extraction: 16
};
const maxPlayers = mode => PLAYER_CAPS[mode] || DEFAULT_MAXP;
const MINP = 2;            // joueurs min pour lancer
const START_IN = 5;        // compte à rebours client (secondes)
const WEAPONS = new Set(["pistol", "pistol_mk2", "pistol_heavy", "pistol_silenced", "smg_vector", "smg_mp5", "rifle", "rifle_burst", "rifle_scar", "rifle_aug", "rifle_lmg", "shotgun", "shotgun_auto", "shotgun_slug", "shotgun_tactical", "sniper", "sniper_heavy", "dmr_scout", "sniper_dragunov", "pistol_glock18", "smg_p90", "rifle_hk416", "shotgun_rem870", "special_rpg", "special_crossbow", "special_grenadelauncher", "special_barrett", "special_benelli", "special_minimi", "special_ballisticknife", "special_m32"]);
const LOOT = new Set(["ammo", "med", "armor", "plate_head", "plate_torso", "plate_armL", "plate_armR", "plate_legL", "plate_legR", "grenade", "incend", "flash", "smoke", "pistol", "pistol_mk2", "pistol_heavy", "pistol_silenced", "smg_vector", "smg_mp5", "rifle", "rifle_burst", "rifle_scar", "rifle_aug", "rifle_lmg", "shotgun", "shotgun_auto", "shotgun_slug", "shotgun_tactical", "sniper", "sniper_heavy", "dmr_scout", "sniper_dragunov", "special_rpg", "special_crossbow", "special_grenadelauncher", "special_barrett", "special_benelli", "special_minimi", "special_ballisticknife", "special_m32"]);
// Valeurs de référence serveur : elles empêchent un client de choisir librement ses dégâts.
const WEAPON_RULES = {
  // [dégâts par projectile, délai minimum entre tirs, portée maximale]
  pistol:[24,.30,560], pistol_mk2:[31,.36,590], pistol_heavy:[48,.55,620], pistol_silenced:[27,.25,640],
  smg_vector:[9,.055,460], smg_mp5:[12,.075,540], rifle:[13,.095,700], rifle_burst:[19,.16,760],
  rifle_scar:[17,.11,820], rifle_aug:[18,.105,860], rifle_lmg:[11,.065,760], shotgun:[10,.85,300],
  shotgun_auto:[7,.48,320], shotgun_slug:[62,.95,520], shotgun_tactical:[8,.62,340], sniper:[85,1.25,1250],
  sniper_heavy:[90,1.8,1500], dmr_scout:[68,.72,1080], sniper_dragunov:[82,.82,1180], pistol_glock18:[19,.085,520], smg_p90:[10,.062,560], rifle_hk416:[16,.09,840], shotgun_rem870:[11,.92,315],
  special_rpg:[92,1.65,1050], special_crossbow:[78,1.15,920], special_grenadelauncher:[68,1.35,900], special_barrett:[125,2.8,1600], special_benelli:[34,.82,420], special_minimi:[28,.105,900], special_ballisticknife:[85,.9,520], special_m32:[62,1.05,860]
};
const WEAPON_AMMO = {
  pistol:[12,72,1], pistol_mk2:[15,90,1], pistol_heavy:[8,48,1], pistol_silenced:[17,102,1],
  smg_vector:[35,210,1], smg_mp5:[30,180,1], rifle:[30,180,1], rifle_burst:[24,144,1],
  rifle_scar:[36,216,1], rifle_aug:[30,180,1], rifle_lmg:[60,360,1],
  shotgun:[6,36,8], shotgun_auto:[10,60,7], shotgun_slug:[5,30,1], shotgun_tactical:[8,48,9],
  sniper:[5,30,1], sniper_heavy:[3,18,1], dmr_scout:[10,60,1], sniper_dragunov:[10,60,1], pistol_glock18:[33,198,1], smg_p90:[50,300,1], rifle_hk416:[30,180,1], shotgun_rem870:[7,42,8],
  special_rpg:[1,5,1], special_crossbow:[1,8,1], special_grenadelauncher:[4,20,1], special_barrett:[5,20,1], special_benelli:[7,42,8], special_minimi:[100,300,1], special_ballisticknife:[1,5,1], special_m32:[6,24,1]
};
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const TEAM_MODES = new Set(["confirmed", "data", "domination", "ctf", "convoy", "extraction", "team-deathmatch", "team-gun"]);
const MODES = new Set(["br", "squad", "duel", "train", "ranked", "gun", ...TEAM_MODES]);
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function num(v, lo, hi) { v = Number(v); return Number.isFinite(v) && v >= lo && v <= hi ? v : null; }
function int(v, lo, hi) { v = num(v, lo, hi); return v === null ? null : Math.round(v); }
function cleanName(v, fallback) {
  if (typeof v !== "string") return fallback;
  const s = v.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16);
  return s.length >= 2 ? s : fallback;
}

module.exports = function attachOnline(io, opts = {}) {
  const getAccount = opts.getAccount || (() => null);
  const getRank = opts.getRank || (async () => ({ rating: 1000, games: 0, wins: 0 }));
  const saveRank = opts.saveRank || (async () => false);
  const getLeaderboard = opts.getLeaderboard || (async () => []);
  const areFriends = opts.areFriends || (async () => false);
  const SEASON_1_START = Date.UTC(2027, 0, 1, 0, 0, 0);
  const SEASON_1_END = Date.UTC(2027, 3, 1, 0, 0, 0);
  const seasonId = () => { const d = new Date(); return d.getUTCFullYear() + "-S" + (Math.floor(d.getUTCMonth() / 3) + 1); };
  const seasonOneActive = () => Date.now() >= SEASON_1_START && Date.now() < SEASON_1_END;
  const divisionFor = score => score >= 2200 ? "Élite" : score >= 1800 ? "Diamant" : score >= 1500 ? "Or" : score >= 1200 ? "Argent" : "Bronze";
  const seasonPrize = division => ({
    "Bronze": { title: "Survivant Bronze", cosmeticToken: "season_bronze" },
    "Argent": { title: "Combattant Argent", cosmeticToken: "season_silver" },
    "Or": { title: "Vétéran Or", cosmeticToken: "season_gold" },
    "Diamant": { title: "Élite Diamant", cosmeticToken: "season_diamond" },
    "Élite": { title: "Légende de Zone Morte", cosmeticToken: "season_elite" }
  })[division];
  const rankInfo = async socket => {
    const name = getAccount(socket), season = seasonId();
    if (!name) return { eligible: false, rating: 1000, seasonRating: 0, season, games: 0, wins: 0, division: "Non classé", seasonRewards: [], seasonHistory: [] };
    let r = await getRank(name) || {};
    // À la première connexion d'une nouvelle saison, clôture la précédente et crédite sa récompense une seule fois.
    if (r.seasonId && r.seasonId !== season && Number(r.seasonGames) > 0) {
      const completedSeason = r.seasonId;
      const finalDivision = divisionFor(Math.max(0, Number(r.seasonRating) || 0));
      const rewards = Array.isArray(r.seasonRewards) ? r.seasonRewards.slice(-19) : [];
      if (!rewards.some(x => x && x.season === completedSeason)) {
        const prize = seasonPrize(finalDivision);
        rewards.push({ season: completedSeason, division: finalDivision, ...prize, awardedAt: Date.now() });
      }
      const history = Array.isArray(r.seasonHistory) ? r.seasonHistory.slice(-19) : [];
      if (!history.some(x => x && x.season === completedSeason)) history.push({ season: completedSeason, rating: Math.max(0, Number(r.seasonRating) || 0), games: Math.max(0, Number(r.seasonGames) || 0), wins: Math.max(0, Number(r.seasonWins) || 0), division: finalDivision });
      r = { ...r, seasonRewards: rewards, seasonHistory: history, previousSeasonId: completedSeason, previousSeasonDivision: finalDivision, seasonId: season, seasonRating: 0, seasonGames: 0, seasonWins: 0 };
      await saveRank(name, r);
    }
    const rating = Math.max(0, Math.min(5000, Math.round(Number(r.rating) || 1000)));
    return { eligible: true, rating, seasonRating: r.seasonId === season ? Math.max(0, Number(r.seasonRating) || 0) : 0, season, games: Math.max(0, Number(r.games) || 0), wins: Math.max(0, Number(r.wins) || 0), division: divisionFor(rating), seasonDivision: divisionFor(r.seasonRating || 0), seasonRewards: Array.isArray(r.seasonRewards) ? r.seasonRewards.slice(-5).reverse() : [], seasonHistory: Array.isArray(r.seasonHistory) ? r.seasonHistory.slice(-5).reverse() : [] };
  };
  const MM_WAIT = opts.mmWait || 15000;
  const queue = [];                 // sockets en recherche
  const parties = new Map();        // code -> { code, members:[socket] }
  const matches = new Map();
  const accountSockets = new Map();        // id -> match
  let mmTimer = null, mmDeadline = 0, online = 0;

  const eta = () => (mmDeadline ? Math.max(0, Math.ceil((mmDeadline - Date.now()) / 1000)) : null);
  function eligibleGroup(mode) {
    const waiting = queue.filter(s => (s.data.mmMode || "br") === mode && s.connected);
    if (waiting.length < MINP) return [];
    if (mode !== "ranked") return waiting.slice(0, maxPlayers(mode));
    const first = waiting[0], waited = Math.max(0, Date.now() - (first.data.mmJoinedAt || Date.now()));
    const tolerance = Math.min(1200, 250 + Math.floor(waited / 10000) * 150);
    const base = Number(first.data.mmRating) || 1000;
    return waiting.filter(s => Math.abs((Number(s.data.mmRating) || 1000) - base) <= tolerance).slice(0, maxPlayers(mode));
  }
  function qBroadcast() {
    for (const s of queue) {
      const mode = s.data.mmMode || "br";
      const group = eligibleGroup(mode);
      s.emit("mm", { n: group.length, min: MINP, eta: eta(), mode, rating: s.data.mmRating ?? null, tolerance: mode === "ranked" ? Math.min(1200, 250 + Math.floor(Math.max(0, Date.now() - (s.data.mmJoinedAt || Date.now())) / 10000) * 150) : null });
    }
  }
  function qClear() { if (mmTimer) clearTimeout(mmTimer); mmTimer = null; mmDeadline = 0; }
  function qUpdate() {
    for (const mode of ["ranked", "br", "squad"]) {
      const group = eligibleGroup(mode);
      if (group.length >= maxPlayers(mode)) { qClear(); launch(group.slice(0, maxPlayers(mode)), mode); return qUpdate(); }
    }
    const canStart = ["ranked", "br", "squad"].some(mode => eligibleGroup(mode).length >= MINP);
    if (canStart && !mmTimer) {
      mmDeadline = Date.now() + MM_WAIT;
      mmTimer = setTimeout(() => {
        mmTimer = null; mmDeadline = 0;
        for (const mode of ["ranked", "br"]) {
          const group = eligibleGroup(mode);
          if (group.length >= MINP) { launch(group.slice(0, maxPlayers(mode)), mode); break; }
        }
        qUpdate();
      }, MM_WAIT);
      if (mmTimer.unref) mmTimer.unref();
    } else if (!canStart) qClear();
    qBroadcast();
  }
  function qRemove(s) { const i = queue.indexOf(s); if (i >= 0) { queue.splice(i, 1); s.data.mmMode = null; s.data.mmJoinedAt = 0; s.emit("mm", null); qUpdate(); } }
  const tick = setInterval(() => {
    try {
    if (queue.length) qBroadcast();
    const now = Date.now();
    for (const m of matches.values()) {
      if (m.over) continue;
      if (m.mode === "domination" && m.objective && Array.isArray(m.objective.points)) {
        const dt = Math.min(1, Math.max(0, (now - (m.objective.lastTick || now)) / 1000));
        m.objective.lastTick = now;
        for (const point of m.objective.points) {
          const nearby = [...m.players.values()].filter(p => !p.left && p.alive && p.x !== null && p.lv === point.lv && (!p.lv || p.bi === point.bi) && Math.hypot(p.x-point.x,p.y-point.y) < 360);
          const teams = [...new Set(nearby.map(p => p.teamId).filter(Number.isInteger))];
          if (teams.length > 1) { point.contested = true; point.team = -1; point.progress = 0; }
          else if (teams.length === 1) {
            point.contested = false; const team = teams[0];
            if (point.owner === team) { point.team = -1; point.progress = 1; }
            else {
              if (point.team !== team) { point.team = team; point.progress = 0; }
              point.progress = Math.min(1, (point.progress || 0) + dt / 6);
              if (point.progress >= 1) { point.owner = team; point.team = -1; point.progress = 1; }
            }
          } else {
            point.contested = false; point.team = -1;
            if (point.owner >= 0) { point.progress = Math.max(0, (point.progress || 1) - dt / 6); if (point.progress <= 0) { point.owner = -1; point.progress = 0; } }
            else point.progress = 0;
          }
        }
        const owned = [0,1].map(team => m.objective.points.filter(p => p.owner === team).length);
        m.objective.scores[0] = Math.min(100, m.objective.scores[0] + owned[0] * dt);
        m.objective.scores[1] = Math.min(100, m.objective.scores[1] + owned[1] * dt);
        io.to(m.room).emit("objective-state", { mode:"domination", points:m.objective.points, scores:m.objective.scores });
        const winnerTeam = m.objective.scores[0] >= 100 ? 0 : m.objective.scores[1] >= 100 ? 1 : null;
        if (winnerTeam !== null) { m.over = true; emitMatchEnd(m, { w:null, team:winnerTeam, reason:"domination-score" }); const timer=setTimeout(()=>matches.delete(m.id),60000); if(timer.unref)timer.unref(); }
      }
      if (m.mode === "extraction" && m.objective && m.objective.item && m.objective.evac) {
        const o=m.objective,dt=Math.min(.5,Math.max(0,(now-(o.lastTick||now))/1000));o.lastTick=now;
        if(o.carrier){const carrier=m.players.get(o.carrier);if(carrier&&!carrier.left&&carrier.alive){o.item.x=carrier.x;o.item.y=carrier.y;o.item.lv=carrier.lv;o.item.bi=carrier.bi;}else{o.carrier=null;o.carrierTeam=null;o.timer=0;}}
        if(!o.carrier){
          const picker=[...m.players.values()].find(p=>!p.left&&p.alive&&p.x!==null&&p.lv===o.item.lv&&(!p.lv||p.bi===o.item.bi)&&Math.hypot(p.x-o.item.x,p.y-o.item.y)<38);
          if(picker){o.carrier=picker.id;o.carrierTeam=picker.teamId;o.timer=0;}
        }
        let contested=false,inside=false;
        if(o.carrier){
          const carrier=m.players.get(o.carrier);
          if(carrier&&carrier.alive&&Number.isInteger(carrier.teamId)){
            const same=carrier.lv===o.evac.lv&&(!carrier.lv||carrier.bi===o.evac.bi);
            inside=same&&Math.hypot(carrier.x-o.evac.x,carrier.y-o.evac.y)<95;
            contested=[...m.players.values()].some(p=>!p.left&&p.alive&&p.teamId!==carrier.teamId&&p.lv===carrier.lv&&(!p.lv||p.bi===carrier.bi)&&Math.hypot(p.x-carrier.x,p.y-carrier.y)<145);
            if(inside&&!contested)o.timer+=dt;else if(o.timer>0)o.timer=Math.max(0,o.timer-dt*1.5);
            if(o.timer>=5){m.over=true;emitMatchEnd(m, {w:null,team:carrier.teamId,reason:"extraction-complete"});const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();}
          }
        }
        o.contested=contested;
        io.to(m.room).emit("objective-state",{mode:"extraction",extraction:o});
      }
      if (m.mode === "convoy" && m.objective && m.objective.start && m.objective.end) {
        const o=m.objective, dt=Math.min(.5,Math.max(0,(now-(o.lastTick||now))/1000));o.lastTick=now;
        const nearby=[...m.players.values()].filter(p=>!p.left&&p.alive&&p.x!==null&&p.lv===o.start.lv&&(!p.lv||p.bi===o.start.bi)&&Math.hypot(p.x-o.x,p.y-o.y)<155);
        const escort=nearby.some(p=>p.teamId===0), contested=nearby.some(p=>p.teamId===1);
        o.paused=!escort||contested;
        if(!o.paused){o.progress=Math.min(o.length,o.progress+dt*34);const t=o.length?o.progress/o.length:1;o.x=o.start.x+(o.end.x-o.start.x)*t;o.y=o.start.y+(o.end.y-o.start.y)*t;}
        io.to(m.room).emit("objective-state",{mode:"convoy",convoy:o});
        if(o.progress>=o.length){m.over=true;emitMatchEnd(m, {w:null,team:0,reason:"convoy-arrived"});const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();}
      }
      if (m.mode === "data" && m.objective && Array.isArray(m.objective.chips)) {
        const dt = Math.min(1, Math.max(0, (now - (m.objective.lastTick || now)) / 1000));
        m.objective.lastTick = now;
        for (const chip of m.objective.chips) {
          if (chip.takenBy !== null) continue;
          const picker = [...m.players.values()].find(p => !p.left && p.alive && p.x !== null && p.lv === chip.lv && (!p.lv || p.bi === chip.bi) && Math.hypot(p.x-chip.x,p.y-chip.y) < 36);
          if (picker && Number.isInteger(picker.teamId)) { chip.takenBy=picker.teamId; m.objective.collected[picker.teamId]++; }
        }
        for (const team of [0,1]) {
          const base=m.objective.bases[team];
          if (m.objective.collected[team] >= 3 && base) {
            const extractor=[...m.players.values()].find(p=>!p.left&&p.alive&&p.teamId===team&&p.x!==null&&p.lv===base.lv&&(!p.lv||p.bi===base.bi)&&Math.hypot(p.x-base.x,p.y-base.y)<82);
            if(extractor){m.over=true;emitMatchEnd(m, {w:null,team,reason:"data-extracted"});const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();}
          }
        }
        io.to(m.room).emit("objective-state",{mode:"data",chips:m.objective.chips,collected:m.objective.collected,bases:m.objective.bases});
      }
      if (m.mode === "ctf" && m.objective && Array.isArray(m.objective.flags)) {
        const flags=m.objective.flags;
        for (const flag of flags) if (flag.carrier) {
          const carrier=m.players.get(flag.carrier);
          if (carrier && !carrier.left && carrier.alive) { flag.x=carrier.x; flag.y=carrier.y; flag.lv=carrier.lv; flag.bi=carrier.bi; }
          else { flag.carrier=null; flag.dropped=true; }
        }
        for (const flag of flags) {
          const near=[...m.players.values()].filter(p=>!p.left&&p.alive&&p.x!==null&&p.lv===flag.lv&&(!p.lv||p.bi===flag.bi)&&Math.hypot(p.x-flag.x,p.y-flag.y)<38);
          for (const player of near) {
            if (flag.carrier || flags.some(f=>f.carrier===player.id)) continue;
            if (player.teamId===flag.team) {
              if (flag.dropped) { flag.x=flag.home.x;flag.y=flag.home.y;flag.lv=flag.home.lv;flag.bi=flag.home.bi;flag.dropped=false; }
            } else { flag.carrier=player.id;flag.dropped=false; }
          }
        }
        for (const team of [0,1]) {
          const own=flags.find(f=>f.team===team), enemy=flags.find(f=>f.team!==team);
          const carrier=enemy&&enemy.carrier&&m.players.get(enemy.carrier);
          if (carrier&&carrier.alive&&carrier.teamId===team&&own&&!own.carrier&&!own.dropped&&carrier.lv===own.home.lv&&(!carrier.lv||carrier.bi===own.home.bi)&&Math.hypot(carrier.x-own.home.x,carrier.y-own.home.y)<70) {
            enemy.carrier=null;enemy.x=enemy.home.x;enemy.y=enemy.home.y;enemy.lv=enemy.home.lv;enemy.bi=enemy.home.bi;enemy.dropped=false;
            m.objective.scores[team]++;
            if(m.objective.scores[team]>=3){m.over=true;emitMatchEnd(m, {w:null,team,reason:"ctf-score"});const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();}
          }
        }
        io.to(m.room).emit("objective-state",{mode:"ctf",flags,scores:m.objective.scores});
      }
    }
    } catch (error) {
      console.error("Erreur dans la boucle des objectifs multijoueur:", error);
    }
  }, 500);
  if (tick.unref) tick.unref();

  // ---- salons entre amis
  const hostOf = p => p.members.find(s => s.data.cid === p.hostCid) || p.members[0] || null;
  const pubParty = p => { const h = hostOf(p); return { code: p.code, mode: p.mode || "br", options: p.options || { mapIndex: null, timeOfDay: "auto" }, host: h ? h.id : null, members: p.members.map(s => ({ id: s.id, name: s.data.name })) }; };
  function dropParty(code) { const p = parties.get(code); if (p && p.expire) clearTimeout(p.expire); parties.delete(code); }
  function pBroadcast(p) { const d = pubParty(p); for (const s of p.members) s.emit("party", d); }
  function restorePartyAfterMatch(m) {
    if (!m || !m.partyCode) return;
    const party = parties.get(m.partyCode);
    if (party) { party.inMatch = false; pBroadcast(party); }
  }
  function emitMatchEnd(m, result) {
    io.to(m.room).emit("match-end", result);
    restorePartyAfterMatch(m);
  }
  // soft = déconnexion réseau (téléphone en veille, changement d'appli) : le salon de l'hôte est gardé 4 min
  // pour qu'il puisse revenir (party-resume) avec le même code.
  function leaveParty(s, soft) {
    const code = s.data.party; if (!code) return;
    s.data.party = null; if (!soft) s.emit("party", null);
    const p = parties.get(code); if (!p) return;
    const wasHost = s.data.cid === p.hostCid;
    p.members = p.members.filter(x => x !== s);
    if (soft && wasHost) {
      if (p.expire) clearTimeout(p.expire);
      p.expire = setTimeout(() => {
        p.expire = null;
        if (!parties.has(code) || p.members.some(x => x.data.cid === p.hostCid)) return;
        if (!p.members.length) return dropParty(code);
        p.hostCid = p.members[0].data.cid; pBroadcast(p);
      }, 240000);
      if (p.expire.unref) p.expire.unref();
      if (p.members.length) pBroadcast(p);
      return;
    }
    if (!p.members.length) return dropParty(code);
    if (wasHost) p.hostCid = p.members[0].data.cid;
    pBroadcast(p);
  }
  function newCode() { for (;;) { let c = ""; for (let i = 0; i < 5; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]; if (!parties.has(c)) return c; } }

  // ---- parties
  function launch(list, mode, roomOptions = {}) {
    const partyCode = list.length && list[0].data.party && parties.has(list[0].data.party) ? list[0].data.party : null;
    for (const s of list) {
      const i = queue.indexOf(s); if (i >= 0) queue.splice(i, 1);
      s.data.mmMode = null; s.data.mmJoinedAt = 0; s.emit("mm", null);
    }
    const party = partyCode && parties.get(partyCode);
    if (party) party.inMatch = true;
    const id = crypto.randomBytes(5).toString("hex");
    const gameMode = MODES.has(mode) ? mode : "br";
    const mapIndex = Number.isInteger(roomOptions.mapIndex) && roomOptions.mapIndex >= 0 && roomOptions.mapIndex < 13 ? roomOptions.mapIndex : null;
    const timeOfDay = ["auto", "morning", "afternoon", "evening", "night"].includes(roomOptions.timeOfDay) ? roomOptions.timeOfDay : "auto";
    const m = { id, room: "m:" + id, mode: gameMode, mapIndex, timeOfDay, partyCode, over: false, seed: crypto.randomInt(1, 2147483646), players: new Map(), lootClaims: new Set(), teamMode: TEAM_MODES.has(gameMode) || gameMode === "squad", objective: null, objectiveScores: [0, 0], objectiveLoot: new Map() };
    for (const s of list) {
      s.data.match = id; s.join(m.room);
      m.players.set(s.id, { id: s.id, name: s.data.name, account: getAccount(s) || null, teamId: gameMode === "squad" ? Math.floor(m.players.size / 2) : gameMode === "domination" ? Math.floor(m.players.size / 4) : TEAM_MODES.has(gameMode) ? (m.players.size % 2) : null, alive: true, downed: false, bleedTimer: null, left: false, x: null, y: null, lv: 0, bi: -1, moveAt: 0, weapon: "pistol", hb: { t: Date.now(), n: 40 }, lastWeaponHit: Object.create(null), bodyHealth: { head: 100, torso: 100, armL: 100, armR: 100, legL: 100, legR: 100 }, bodyArmor: { head: 0, torso: 0, armL: 0, armR: 0, legL: 0, legR: 0 },
      ammo: { pistol: { mag: 12, reserve: 72 } }, gunStage: 0, reloadUntil: Object.create(null),
      lastShotAt: Object.create(null), shotCredits: Object.create(null), claimedLoot: new Set(), streakScore:0, streakReady:[], streakUsed:[], streakLoadout:['deathmachine','warmachine','dogs'], streakDogsUntil:0 });
    }
    matches.set(id, m);
    const players = [...m.players.values()].map(p => ({ id: p.id, name: p.name, teamId: p.teamId }));
    for (const s of list) s.emit("match-start", { seed: m.seed, players, startIn: START_IN, mode: gameMode, teamMode: m.teamMode, mapIndex: m.mapIndex, timeOfDay: m.timeOfDay });
  }
  function checkEnd(m) {
    if (m.over) return;
    const alive = [...m.players.values()].filter(p => p.alive);
    if (m.mode === "confirmed" || m.mode === "domination" || m.mode === "ctf" || m.mode === "data" || m.mode === "convoy" || m.mode === "extraction" || m.mode === "team-deathmatch" || m.mode === "team-gun") return; // Ces modes se terminent par leur objectif, pas par élimination.
    if (m.mode === "squad") {
      const teams = [...new Set([...m.players.values()].filter(p => !p.left).map(p => p.teamId))].map(teamId => [...m.players.values()].filter(p => !p.left && p.teamId === teamId));
      const aliveTeams = teams.filter(team => team.some(p => p.alive));
      if (aliveTeams.length > 1) return;
      m.over = true;
      const winnerTeam = aliveTeams.length ? aliveTeams[0][0].teamId : null;
      const winner = aliveTeams.length ? ((aliveTeams[0].find(p => p.alive) || {}).id || null) : null;
      emitMatchEnd(m, { w: winner, team: winnerTeam, reason: "last-duo-standing" });
      const timer = setTimeout(() => matches.delete(m.id), 60000); if (timer.unref) timer.unref();
      return;
    }
    if (m.teamMode) {
      const teams = [0, 1].map(teamId => [...m.players.values()].filter(p => !p.left && p.teamId === teamId));
      if (teams[0].some(p => p.alive) && teams[1].some(p => p.alive)) return;
      m.over = true;
      const winnerTeam = teams[0].some(p => p.alive) ? 0 : teams[1].some(p => p.alive) ? 1 : null;
      const winner = winnerTeam === null ? null : ((teams[winnerTeam].find(p => p.alive) || {}).id || null);
      emitMatchEnd(m, { w: winner, team: winnerTeam, reason: "team-elimination" });
      const timer = setTimeout(() => matches.delete(m.id), 60000); if (timer.unref) timer.unref();
      return;
    }
    if (m.mode === "gun") {
      if (alive.length > 1) return;
      m.over = true;
      emitMatchEnd(m, { w: alive.length ? alive[0].id : null });
      const timer = setTimeout(() => matches.delete(m.id), 60000); if (timer.unref) timer.unref();
      return;
    }
    if (alive.length > 1) return;
    m.over = true;
    const winner = alive.length ? alive[0].id : null;
    if (m.mode === "ranked" && !m.rankedSettled) {
      m.rankedSettled = true;
      const rows = [...m.players.values()].filter(p => !p.left);
      Promise.all(rows.map(async p => {
        const account = p.account;
        if (!account) return { id: p.id, rating: null, delta: 0, division: "Non classé" };
        const before = await getRank(account); const oldRating = Math.max(0, Math.round(Number(before && before.rating) || 1000));
        const season = seasonId(), sameSeason = before && before.seasonId === season;
        const oldSeason = sameSeason ? Math.max(0, Number(before.seasonRating) || 0) : 0;
        const won = p.id === winner; const delta = won ? 25 : -15; const rating = Math.max(0, Math.min(5000, oldRating + delta));
        const seasonRating = Math.max(0, Math.min(5000, oldSeason + delta));
        let seasonRewards = Array.isArray(before && before.seasonRewards) ? before.seasonRewards.slice(-19) : [];
        let seasonHistory = Array.isArray(before && before.seasonHistory) ? before.seasonHistory.slice(-19) : [];
        if (!sameSeason && before && before.seasonId && Number(before.seasonGames) > 0 && !seasonRewards.some(x => x && x.season === before.seasonId)) {
          const oldDivision = divisionFor(Math.max(0, Number(before.seasonRating) || 0));
          seasonRewards.push({ season: before.seasonId, division: oldDivision, ...seasonPrize(oldDivision), awardedAt: Date.now() });
          seasonHistory.push({ season: before.seasonId, rating: Math.max(0, Number(before.seasonRating) || 0), games: Math.max(0, Number(before.seasonGames) || 0), wins: Math.max(0, Number(before.seasonWins) || 0), division: oldDivision });
        }
        await saveRank(account, { ...(before || {}), seasonRewards, seasonHistory, rating, seasonRating, seasonId: season, seasonGames: (sameSeason ? Number(before.seasonGames) || 0 : 0) + 1, seasonWins: (sameSeason ? Number(before.seasonWins) || 0 : 0) + (won ? 1 : 0), games: (Number(before && before.games) || 0) + 1, wins: (Number(before && before.wins) || 0) + (won ? 1 : 0), updatedAt: Date.now() });
        return { id: p.id, rating, seasonRating, delta, division: rating >= 2200 ? "Élite" : rating >= 1800 ? "Diamant" : rating >= 1500 ? "Or" : rating >= 1200 ? "Argent" : "Bronze" };
      })).then(results => io.to(m.room).emit("ranked-result", { results })).catch(err => console.error("Classement non sauvegardé:", err));
    }
    emitMatchEnd(m, { w: winner });
    const t = setTimeout(() => matches.delete(m.id), 60000); if (t.unref) t.unref();
  }
  function leaveMatch(s) {
    const m = matches.get(s.data.match); s.data.match = null;
    if (!m) return;
    const me = m.players.get(s.id); if (!me || me.left) return;
    me.left = true;
    if (me.bleedTimer) clearTimeout(me.bleedTimer); me.bleedTimer = null;
    const wasAlive = me.alive; me.alive = false;
    s.leave(m.room);
    if (wasAlive) s.to(m.room).emit("gone", { i: s.id });
    if ([...m.players.values()].every(p => p.left)) { matches.delete(m.id); restorePartyAfterMatch(m); return; }
    checkEnd(m);
  }

  io.on("connection", socket => {
    socket.data = socket.data || {};
    const acc = getAccount(socket) || null;
    socket.data.name = acc || "Invité-" + String(socket.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 4);
    socket.data.party = null; socket.data.match = null; socket.data.watching = null;
    const accountKey = acc ? String(acc).toLowerCase() : null;
    if (accountKey) { socket.data.accountSocketKey = accountKey; if (!accountSockets.has(accountKey)) accountSockets.set(accountKey, new Set()); accountSockets.get(accountKey).add(socket); }
    { const c = socket.handshake && socket.handshake.auth && socket.handshake.auth.cid; socket.data.cid = ID_RE.test(String(c)) ? String(c) : socket.id; }
    const bucket = { t: Date.now(), n: 120 };
    const allow = () => { const t = Date.now(); bucket.n = Math.min(120, bucket.n + (t - bucket.t) * .12); bucket.t = t; if (bucket.n < 1) return false; bucket.n--; return true; };
    const setName = p => { if (!acc && p && typeof p === "object") socket.data.name = cleanName(p.name, socket.data.name); };
    online++; io.emit("pop", { n: online });

    socket.on("watch-friend", async (payload, callback) => {
      const reply = typeof callback === "function" ? callback : () => {};
      try {
        const requester = getAccount(socket), wanted = payload && typeof payload.username === "string" ? payload.username.trim() : "";
        if (!requester || !/^[A-Za-z0-9_]{3,20}$/.test(wanted) || !(await areFriends(requester, wanted))) { reply({ok:false,error:"Tu peux uniquement regarder un ami confirmé."}); return; }
        if (socket.data.match || socket.data.party) { reply({ok:false,error:"Quitte d'abord ta partie ou ton groupe."}); return; }
        const wantedKey = wanted.toLowerCase();
        // La session peut avoir été authentifiée après l'ouverture du socket :
        // ne dépend pas uniquement de l'index construit à la connexion.
        const candidates = new Set(accountSockets.get(wantedKey) || []);
        for (const candidate of io.sockets.sockets.values()) {
          if (!candidate.connected) continue;
          const liveAccount = getAccount(candidate);
          if (liveAccount && String(liveAccount).toLowerCase() === wantedKey) {
            candidates.add(candidate);
            if (!accountSockets.has(wantedKey)) accountSockets.set(wantedKey, new Set());
            accountSockets.get(wantedKey).add(candidate);
            candidate.data.accountSocketKey = wantedKey;
          }
        }
        const targetSocket = [...candidates].find(q => q.connected && q.data.match && matches.has(q.data.match));
        const match = targetSocket && matches.get(targetSocket.data.match), target = match && match.players.get(targetSocket.id);
        if (!match || match.over || !target || target.left) { reply({ok:false,error:"Cet ami n'est pas actuellement en partie."}); return; }
        if (socket.data.watching) { const prev=matches.get(socket.data.watching); if(prev)socket.leave(prev.room); }
        socket.data.watching=match.id; socket.join(match.room);
        const players=[...match.players.values()].filter(p=>!p.left).map(p=>({id:p.id,name:p.name,teamId:p.teamId,alive:p.alive,downed:p.downed,x:p.x,y:p.y,lv:p.lv,bi:p.bi}));
        players.sort((a,b)=>a.id===target.id?-1:b.id===target.id?1:0);
        socket.emit("match-start",{seed:match.seed,players,startIn:0,mode:match.mode,teamMode:match.teamMode,spectator:true,targetId:target.id,targetName:target.name});
        reply({ok:true,name:target.name,mode:match.mode});
      } catch(err) { console.error("Erreur observation ami:",err); reply({ok:false,error:"Impossible de rejoindre l'observation."}); }
    });
    socket.on("hello", (p, cb) => { setName(p); if (typeof cb === "function") cb({ id: socket.id, name: socket.data.name, account: !!acc, pop: online }); rankInfo(socket).then(r => socket.emit("ranked-info", r)).catch(err => { console.error("Erreur informations classées:", err); socket.emit("ranked-error", { message: "Informations de classement momentanément indisponibles." }); }); });
    socket.on("ranked-leaderboard", async () => {
      try { const season = seasonId(); const rows = await getLeaderboard(season); socket.emit("ranked-leaderboard", { season, rows: Array.isArray(rows) ? rows : [] }); }
      catch (err) { socket.emit("ranked-leaderboard", { season: seasonId(), rows: [], error: "Classement momentanément indisponible." }); }
    });

    socket.on("mm-join", async p => {
      try {
      if (!allow() || socket.data.match) return;
      setName(p); leaveParty(socket);
      const mode = p && ["ranked", "squad"].includes(p.mode) ? p.mode : "br";
      if (mode === "ranked" && !getAccount(socket)) { socket.emit("ranked-error", { message: "Le matchmaking classé exige un compte connecté." }); return; }
      if (mode === "ranked" && Date.now() < SEASON_1_START) { socket.emit("ranked-error", { message: "La Saison 1 de Zone Morte ouvre le 1er janvier 2027 à 00:00 UTC. Le classé est encore en pré-saison." }); return; }
      qRemove(socket);
      socket.data.mmMode = mode;
      socket.data.mmJoinedAt = Date.now();
      if (mode === "ranked") {
        try { const r = await getRank(getAccount(socket)); socket.data.mmRating = Math.max(0, Math.min(5000, Math.round(Number(r && r.rating) || 1000))); }
        catch { socket.data.mmRating = 1000; }
      } else socket.data.mmRating = null;
      if (!queue.includes(socket)) queue.push(socket);
      qUpdate();
      } catch (error) {
        console.error("Erreur matchmaking:", error);
        socket.emit("mm-error", { message: "Impossible de rejoindre la recherche de partie. Réessaie." });
      }
    });
    socket.on("mm-leave", () => qRemove(socket));

    socket.on("party-create", (p, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      if (!allow() || socket.data.match) return reply({ ok: false, error: "Action impossible." });
      setName(p); qRemove(socket); leaveParty(socket);
      const party = { code: newCode(), mode: "br", options: { mapIndex: null, timeOfDay: "auto" }, members: [socket], hostCid: socket.data.cid, expire: null };
      parties.set(party.code, party); socket.data.party = party.code;
      console.log("[salon] créé " + party.code + " pid=" + process.pid);
      reply({ ok: true, party: pubParty(party) }); pBroadcast(party);
    });
    socket.on("party-join", (p, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      if (!allow() || socket.data.match) return reply({ ok: false, error: "Action impossible." });
      setName(p);
      const code = String((p && p.code) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      const party = parties.get(code);
      if (!party) { console.log("[salon] introuvable: reçu=" + JSON.stringify(p && p.code) + " nettoyé=" + code + " salons=" + [...parties.keys()].join(",") + " pid=" + process.pid); return reply({ ok: false, error: "Salon introuvable." }); }
      if (party.members.length >= maxPlayers(party.mode)) return reply({ ok: false, error: "Salon complet." });
      qRemove(socket); if (socket.data.party !== code) leaveParty(socket);
      if (!party.members.includes(socket)) party.members.push(socket);
      socket.data.party = code;
      reply({ ok: true, party: pubParty(party) }); pBroadcast(party);
    });
    socket.on("party-resume", (p, cb) => {
      const reply = typeof cb === "function" ? cb : () => {};
      if (!allow() || socket.data.match) return reply({ ok: false, error: "Action impossible." });
      setName(p);
      const code = String((p && p.code) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      const party = parties.get(code);
      if (!party) return reply({ ok: false, error: "Salon expiré." });
      qRemove(socket); if (socket.data.party && socket.data.party !== code) leaveParty(socket);
      // Une reprise ne doit pas contourner la limite appliquée lors d’une invitation normale.
      if (!party.members.includes(socket) && party.members.length >= maxPlayers(party.mode)) return reply({ ok: false, error: "Salon complet." });
      if (!party.members.includes(socket)) { if (socket.data.cid === party.hostCid) party.members.unshift(socket); else party.members.push(socket); }
      if (socket.data.cid === party.hostCid && party.expire) { clearTimeout(party.expire); party.expire = null; }
      socket.data.party = code;
      reply({ ok: true, party: pubParty(party) }); pBroadcast(party);
    });
    socket.on("party-leave", () => leaveParty(socket));
    socket.on("party-start", () => {
      if (!allow()) return;
      const party = parties.get(socket.data.party);
      if (!party || hostOf(party) !== socket || party.members.length < MINP) return;
      if (party.inMatch || party.members.some(s => s.data.match)) { socket.emit("party-error", { message: "Tous les joueurs doivent être revenus au salon avant de relancer une partie." }); return; }
      if (party.members.length > maxPlayers(party.mode)) { socket.emit("party-error", { message: "Le salon dépasse la limite de ce mode." }); return; }
      if (party.mode === "ranked" && party.members.some(s => !getAccount(s))) { socket.emit("ranked-error", { message: "Le mode classé exige un compte connecté pour chaque joueur." }); return; }
      launch(party.members.slice(), party.mode, party.options);
    });
    socket.on("party-set-mode", p => {
      if (!allow() || !p) return;
      const party = parties.get(socket.data.party);
      if (!party || hostOf(party) !== socket || !MODES.has(p.mode)) return;
      if (party.inMatch || party.members.some(s => s.data.match)) { socket.emit("party-error", { message: "Attends que tous les joueurs soient revenus au salon pour changer de mode." }); return; }
      if (party.members.length > maxPlayers(p.mode)) { socket.emit("party-error", { message: "Ce mode accepte au maximum " + maxPlayers(p.mode) + " joueurs. Réduis le salon avant de changer de mode." }); return; }
      if (p.mode === "ranked" && party.members.some(s => !getAccount(s))) { socket.emit("ranked-error", { message: "Le mode classé exige un compte connecté pour chaque joueur." }); return; }
      party.mode = p.mode;
      for (const s of party.members) s.emit("party-mode", { mode: party.mode });
      pBroadcast(party);
    });
    socket.on("party-set-options", p => {
      if (!allow() || !p) return;
      const party = parties.get(socket.data.party);
      if (!party || hostOf(party) !== socket) return;
      if (party.inMatch || party.members.some(s => s.data.match)) { socket.emit("party-error", { message: "Attends que tous les joueurs soient revenus au salon pour modifier les réglages." }); return; }
      const rawMap = p.mapIndex;
      const mapIndex = rawMap === null || rawMap === "random" || rawMap === "" ? null : int(rawMap, 0, 12);
      const timeOfDay = ["auto", "morning", "afternoon", "evening", "night"].includes(p.timeOfDay) ? p.timeOfDay : null;
      if (rawMap !== undefined && rawMap !== null && rawMap !== "random" && rawMap !== "" && mapIndex === null) return;
      if (timeOfDay === null) return;
      party.options = { ...(party.options || {}), mapIndex, timeOfDay };
      pBroadcast(party);
    });

    // ---- en partie
    const cur = () => { const m = matches.get(socket.data.match); return m && !m.over ? m : null; };
    socket.on("quick-call", p => {
      if (!allow() || !p || typeof p.id !== "string") return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id); if (!me || !me.alive || !Number.isInteger(me.teamId)) return;
      const phrases = { right: "À droite !", left: "À gauche !", "sector-a": "Zone A !", "sector-b": "Zone B !", "sector-c": "Zone C !", capture: "Capturez les zones !", enemy: "Ennemi repéré !", help: "Besoin d’aide !", regroup: "Regroupez-vous !" };
      const text = phrases[p.id]; if (!text) return;
      const now = Date.now(); if (now - (socket.data.lastQuickCall || 0) < 900) return; socket.data.lastQuickCall = now;
      for (const peer of m.players.values()) if (!peer.left && peer.teamId === me.teamId && peer.id !== socket.id) io.to(peer.id).emit("quick-call", { name: me.name, teamId: me.teamId, text, id: p.id });
    });
    socket.on("st", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id); if (!me || !me.alive) return;
      const x = num(p.x, -1e4, 1e5), y = num(p.y, -1e4, 1e5); if (x === null || y === null) return;
      const now = Date.now();
      if (me.x !== null && me.y !== null && me.moveAt) {
        const elapsed = Math.min(1.25, Math.max(.016, (now - me.moveAt) / 1000));
        // Le jeu autorise 215 unités/s en marche et 300 en sprint. Une marge
        // absorbe les à-coups réseau sans accepter les téléportations répétées.
        const maxStep = (me.downed ? 105 : 300) * elapsed * 1.4 + 22;
        if (Math.hypot(x - me.x, y - me.y) > maxStep) return;
      }
      me.x = x; me.y = y; me.lv = int(p.l, 0, 2) ?? 0; me.bi = int(p.b, -1, 500) ?? -1; me.moveAt = now;
      me.weapon = WEAPONS.has(p.c) ? p.c : me.weapon;
      if (!me.ammo[me.weapon]) {
        const spec = WEAPON_AMMO[me.weapon];
        if (spec) me.ammo[me.weapon] = { mag: spec[0], reserve: spec[1] };
      }
      socket.to(m.room).volatile.emit("st", { i: socket.id, x, y, d: me.downed ? 1 : 0, a: num(p.a, -10, 10) || 0, l: me.lv, b: int(p.b, -1, 500) ?? -1, c: me.weapon, r: p.r ? 1 : 0, ar: num(p.ar, 0, 100) || 0, bodyArmor: me.bodyArmor });
    });
    socket.on("shot", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id);
      if (!me || !me.alive || !WEAPONS.has(p.w) || me.weapon !== p.w) return;
      const spec = WEAPON_AMMO[p.w], rule = WEAPON_RULES[p.w];
      if (!spec || !rule) return;
      const x = num(p.x, -1e4, 1e5), y = num(p.y, -1e4, 1e5), a = num(p.a, -10, 10);
      if (x === null || y === null || a === null || me.x === null) return;
      if (Math.hypot(x - me.x, y - me.y) > 85) return;
      const now = Date.now(), last = me.lastShotAt[p.w] || 0;
      if (now - last < rule[1] * 800) return;
      const ammo = me.ammo[p.w] || (me.ammo[p.w] = { mag: spec[0], reserve: spec[1] });
      if (me.reloadUntil[p.w] && now < me.reloadUntil[p.w]) return;
      if (ammo.mag <= 0) return;
      ammo.mag--; me.lastShotAt[p.w] = now;
      me.shotCredits[p.w] = { count: spec[2], expires: now + 420 };
      socket.to(m.room).emit("shot", { i: socket.id, x, y, a, w: p.w });
    });
    socket.on("reload", p => {
      if (!allow() || !p || !WEAPONS.has(p.w)) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id);
      if (!me || !me.alive || me.weapon !== p.w) return;
      const spec = WEAPON_AMMO[p.w]; if (!spec) return;
      const ammo = me.ammo[p.w] || (me.ammo[p.w] = { mag: spec[0], reserve: spec[1] });
      const rule = WEAPON_RULES[p.w];
      if (ammo.mag >= spec[0] || ammo.reserve <= 0 || (me.reloadUntil[p.w] || 0) > Date.now()) return;
      const reloadMs = Math.max(850, Math.min(3200, spec[0] * 35 + rule[1] * 300));
      me.reloadUntil[p.w] = Date.now() + reloadMs;
      setTimeout(() => {
        if (!matches.has(m.id) || me.left || !me.alive) return;
        const state = me.ammo[p.w]; if (!state) return;
        const loaded = Math.min(spec[0] - state.mag, state.reserve);
        state.mag += loaded; state.reserve -= loaded; me.reloadUntil[p.w] = 0;
        io.to(me.id).emit("reload-ok", { w: p.w, loaded, mag: state.mag, reserve: state.reserve });
      }, reloadMs);
    });
    socket.on("door", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m) return;
      const i = int(p.i, 0, 20000); if (i === null || (p.t !== "o" && p.t !== "b")) return;
      socket.to(m.room).emit("door", { i, t: p.t });
    });
    socket.on("pk", p => {
      if (!allow() || !p || !ID_RE.test(String(p.id))) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id);
      const x = num(p.x, -1e4, 1e5), y = num(p.y, -1e4, 1e5);
      if (!me || !me.alive || me.x === null || x === null || y === null) return;
      if (Math.hypot(x - me.x, y - me.y) > 90) return;
      if (m.mode === "confirmed" && ((int(p.l, 0, 2) ?? 0) !== me.lv || (int(p.b, -1, 500) ?? -1) !== me.bi)) return;
      const id = String(p.id);
      if (m.lootClaims.has(id)) return;
      const lootKind = typeof p.k === "string" ? p.k : "";
      const platePart = lootKind === "armor" ? "torso" : (lootKind.startsWith("plate_") ? lootKind.slice(6) : "");
      if (["head", "torso", "armL", "armR", "legL", "legR"].includes(platePart)) {
        me.bodyArmor = me.bodyArmor || { head: 0, torso: 0, armL: 0, armR: 0, legL: 0, legR: 0 };
        me.bodyArmor[platePart] = Math.min(100, (me.bodyArmor[platePart] || 0) + 50);
        socket.emit("ba", { bodyArmor: me.bodyArmor });
      }
      if (m.mode === "confirmed" && m.objectiveLoot.has(id)) {
        const droppedByTeam = m.objectiveLoot.get(id);
        m.lootClaims.add(id); m.objectiveLoot.delete(id);
        const denied = droppedByTeam === me.teamId;
        if (!denied) m.objectiveScores[me.teamId] = Math.min(6, m.objectiveScores[me.teamId] + 1);
        io.to(m.room).emit("pk", { id });
        io.to(m.room).emit("objective-score", { mode: "confirmed", scores: m.objectiveScores, by: socket.id, denied });
        if (m.objectiveScores[me.teamId] >= 6) {
          m.over = true;
          emitMatchEnd(m, { w: null, team: me.teamId, reason: "confirmed-score" });
          const timer = setTimeout(() => matches.delete(m.id), 60000); if (timer.unref) timer.unref();
        }
        return;
      }
      m.lootClaims.add(id);
      socket.to(m.room).emit("pk", { id });
    });
    socket.on("wd", p => {
      if (!allow() || !p || !WEAPONS.has(p.k) || !ID_RE.test(String(p.id))) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id); if (!me || !me.alive) return;
      const x = num(p.x, -1e4, 1e5), y = num(p.y, -1e4, 1e5);
      if (x === null || y === null) return;
      socket.to(m.room).emit("wd", { x, y, k: p.k, lv: Number(p.lv) || 0, bi: int(p.bi, -1, 500) ?? -1, id: String(p.id) });
    });
    socket.on("ch", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m) return;
      const i = int(p.i, 0, 5000), s = int(p.s, 1, 2147483647); if (i === null || s === null) return;
      socket.to(m.room).emit("ch", { i, s });
    });
    socket.on("hit", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id), tg = m.players.get(String(p.t));
      if (!me || !tg || !me.alive || !tg.alive || tg === me) return;
      const t = Date.now(); me.hb.n = Math.min(40, me.hb.n + (t - me.hb.t) * .04); me.hb.t = t; if (me.hb.n < 1) return; me.hb.n--;
      const knife = p.k === 1;
      if (me.x === null || tg.x === null) return;
      const dist = Math.hypot(me.x - tg.x, me.y - tg.y);
      let d;
      if (knife) {
        if (dist > 140) return;
        d = 999;
      } else {
        const rule = WEAPON_RULES[p.w];
        if (!rule || me.weapon !== p.w || dist > rule[2]) return;
        // Les dégâts sont déterminés par le serveur, jamais par le client.
        d = rule[0];
        const credit = me.shotCredits[p.w], now = Date.now();
        if (!credit || credit.expires < now || credit.count <= 0) return;
        credit.count--;
        if (!credit.count) delete me.shotCredits[p.w];
      }
      // La zone touchée est choisie côté serveur pour empêcher le client
      // de choisir une partie du corps à son avantage.
      const zones = [
        ["head", 12], ["torso", 40], ["armL", 12], ["armR", 12],
        ["legL", 12], ["legR", 12]
      ];
      let roll = crypto.randomInt(100), part = "torso";
      for (const [zone, weight] of zones) {
        roll -= weight;
        if (roll < 0) { part = zone; break; }
      }
      tg.bodyHealth = tg.bodyHealth || { head: 100, torso: 100, armL: 100, armR: 100, legL: 100, legR: 100 };
      tg.bodyArmor = tg.bodyArmor || { head: 0, torso: 0, armL: 0, armR: 0, legL: 0, legR: 0 };
      const incomingDamage = d;
      const absorbed = Math.min(tg.bodyArmor[part] || 0, d);
      tg.bodyArmor[part] = Math.max(0, (tg.bodyArmor[part] || 0) - absorbed);
      d = Math.max(0, d - absorbed);
      const previous = tg.bodyHealth[part] ?? 100;
      const applied = Math.min(previous, d);
      tg.bodyHealth[part] = Math.max(0, previous - d);
      const lost = tg.bodyHealth[part] <= 0;
      const fatal = lost && (part === "head" || part === "torso");
      io.to(tg.id).emit("hit", {
        f: me.id, d: incomingDamage, absorbed, k: knife ? 1 : 0, p: part,
        bodyHealth: tg.bodyHealth, bodyArmor: tg.bodyArmor, lost, fatal
      });
      if (fatal) {
        me.streakScore=(me.streakScore||0)+100;
        me.streakReady=me.streakReady||[];me.streakUsed=me.streakUsed||[];
        for(const sid of (me.streakLoadout||[])){const cost=({uav:375,rcxd:325,hunter:400,deathmachine:600,warmachine:700,dogs:1275})[sid];if(cost&&me.streakScore>=cost&&!me.streakReady.includes(sid)&&!me.streakUsed.includes(sid))me.streakReady.push(sid);}
        io.to(me.id).emit('streak-state',{score:me.streakScore,ready:me.streakReady,used:me.streakUsed});
        tg.streakScore=0;tg.streakReady=[];tg.streakUsed=[];io.to(tg.id).emit('streak-state',{score:0,ready:[],used:[]});
        tg.alive = false;
        tg.downed = false;
        if (tg.bleedTimer) { clearTimeout(tg.bleedTimer); tg.bleedTimer = null; }
        io.to(m.room).emit("dead", { i: tg.id, b: me.id, dr: [] });
        checkEnd(m);
      }
    });
    socket.on("streak-loadout", p => {
      if(!allow()||!p||!Array.isArray(p.ids))return;const m=cur();if(!m)return;const me=m.players.get(socket.id);if(!me||!me.alive)return;
      const valid=new Set(["uav","rcxd","hunter","deathmachine","warmachine","dogs"]);const ids=p.ids.slice(0,3);
      if(ids.length!==3||new Set(ids).size!==3||ids.some(id=>!valid.has(id)))return;
      me.streakLoadout=ids;me.streakScore=0;me.streakReady=[];me.streakUsed=[];io.to(me.id).emit('streak-state',{score:0,ready:[],used:[]});
    });
    socket.on("streak-activate", p => {
      if(!allow()||!p||typeof p.id!=="string")return;const m=cur();if(!m||m.over)return;const me=m.players.get(socket.id);
      const id=p.id,cost=({uav:375,rcxd:325,hunter:400,deathmachine:600,warmachine:700,dogs:1275})[id];
      if(!me||!me.alive||!cost||!(me.streakLoadout||[]).includes(id)||!(me.streakReady||[]).includes(id)||(me.streakUsed||[]).includes(id))return;
      me.streakUsed.push(id);me.streakReady=me.streakReady.filter(q=>q!==id);
      const enemies=[...m.players.values()].filter(q=>q.alive&&!q.left&&q.id!==me.id&&(!Number.isInteger(me.teamId)||q.teamId!==me.teamId));
      const targets=enemies.map(q=>({x:q.x,y:q.y})).filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.y));
      io.to(m.room).emit('streak-fired',{i:me.id,id,x:me.x,y:me.y,targets:id==='uav'?targets:[]});
      io.to(me.id).emit('streak-state',{score:me.streakScore||0,ready:me.streakReady,used:me.streakUsed});
      const strike=target=>{
        if(!target||!target.alive)return;target.bodyHealth=target.bodyHealth||{head:100,torso:100,armL:100,armR:100,legL:100,legR:100};target.bodyArmor=target.bodyArmor||{head:0,torso:0,armL:0,armR:0,legL:0,legR:0};
        const damage=id==='rcxd'?68:id==='hunter'?95:38;const absorbed=Math.min(target.bodyArmor.torso||0,damage);target.bodyArmor.torso=Math.max(0,(target.bodyArmor.torso||0)-absorbed);target.bodyHealth.torso=Math.max(0,target.bodyHealth.torso-(damage-absorbed));
        const fatal=target.bodyHealth.torso<=0;io.to(target.id).emit('hit',{f:me.id,d:damage,absorbed,k:0,p:'torso',bodyHealth:target.bodyHealth,bodyArmor:target.bodyArmor,lost:fatal,fatal});
        if(fatal){target.alive=false;target.downed=false;if(target.bleedTimer)clearTimeout(target.bleedTimer);target.bleedTimer=null;io.to(m.room).emit('dead',{i:target.id,b:me.id,dr:[]});checkEnd(m);}
      };
      if(id==="rcxd"||id==="hunter"){const range=id==="rcxd"?520:780;const target=enemies.filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)).map(q=>({q,d:Math.hypot(q.x-me.x,q.y-me.y)})).filter(q=>q.d<=range).sort((a,b)=>a.d-b.d)[0]?.q;if(target)strike(target);}
      if(id==="dogs"){me.streakDogsUntil=Date.now()+12000;let hits=0;const timer=setInterval(()=>{if(!matches.has(m.id)||m.over||!me.alive||Date.now()>me.streakDogsUntil||hits>=5){clearInterval(timer);return;}const target=[...m.players.values()].filter(q=>q.alive&&!q.left&&q.id!==me.id&&(!Number.isInteger(me.teamId)||q.teamId!==me.teamId)&&Number.isFinite(q.x)&&Number.isFinite(q.y)).map(q=>({q,d:Math.hypot(q.x-me.x,q.y-me.y)})).filter(q=>q.d<650).sort((a,b)=>a.d-b.d)[0]?.q;if(target){hits++;strike(target);}},2100);if(timer.unref)timer.unref();}
    });
    socket.on("down", () => {
      if (!allow()) return;
      const m = cur(); if (!m || m.mode !== "squad") return;
      const me = m.players.get(socket.id); if (!me || !me.alive || me.downed) return;
      me.downed = true;
      if (me.bleedTimer) clearTimeout(me.bleedTimer);
      me.bleedTimer = setTimeout(() => {
        if (!matches.has(m.id) || !me.alive || !me.downed) return;
        me.alive = false; me.downed = false; me.bleedTimer = null;me.streakScore=0;me.streakReady=[];me.streakUsed=[];io.to(me.id).emit('streak-state',{score:0,ready:[],used:[]});
        io.to(m.room).emit("dead", { i: me.id, b: null, dr: [] });
        checkEnd(m);
      }, 45000);
      if (me.bleedTimer.unref) me.bleedTimer.unref();
      io.to(m.room).emit("downed", { i: me.id, seconds: 45 });
    });
    socket.on("revive", p => {
      if (!allow() || !p) return;
      const m = cur(); if (!m || m.mode !== "squad") return;
      const reviver = m.players.get(socket.id), target = m.players.get(String(p.t));
      if (!reviver || !target || !reviver.alive || reviver.downed || !target.alive || !target.downed || target === reviver) return;
      // Une réanimation est réservée aux coéquipiers présents au même étage
      // et dans le même bâtiment, pas aux adversaires ou aux joueurs à travers un plancher.
      if (reviver.teamId !== target.teamId) return;
      if ((reviver.lv || 0) !== (target.lv || 0)) return;
      if ((reviver.lv || target.lv) && reviver.bi !== target.bi) return;
      if (reviver.x === null || target.x === null || Math.hypot(reviver.x-target.x, reviver.y-target.y) > 105) return;
      if (target.bleedTimer) clearTimeout(target.bleedTimer);
      target.bleedTimer = null; target.downed = false;
      io.to(m.room).emit("revived", { i: target.id, by: reviver.id });
    });
    socket.on("objective-init", p => {
      if (!allow() || !p) return;
      const m=cur(); if(!m||m.objective)return;
      if(m.mode==="domination"&&Array.isArray(p.points)){
        const points=p.points.slice(0,3).map((q,i)=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;return{name:["A","B","C"][i],x,y,lv:int(q.lv,0,2)??0,bi:int(q.bi,-1,500)??-1,owner:-1,team:-1,progress:0};});
        if(points.length!==3||points.some(q=>!q))return;
        m.objective={points,scores:[0,0],lastTick:Date.now()};io.to(m.room).emit("objective-state",{mode:"domination",points,scores:[0,0]});
      }else if(m.mode==="extraction"&&p.item&&p.evac&&m.players.get(socket.id)?.teamId===0){
        const point=q=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;return{x,y,lv:int(q.lv,0,2)??0,bi:int(q.bi,-1,500)??-1};};
        const item=point(p.item),evac=point(p.evac);if(!item||!evac||item.lv!==evac.lv||(item.lv&&item.bi!==evac.bi)||Math.hypot(item.x-evac.x,item.y-evac.y)<180)return;
        m.objective={item,evac,carrier:null,carrierTeam:null,timer:0,contested:false,lastTick:Date.now()};
        io.to(m.room).emit("objective-state",{mode:"extraction",extraction:m.objective});
      }else if(m.mode==="convoy"&&p.start&&p.end&&m.players.get(socket.id)?.teamId===0){
        const point=q=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;return{x,y,lv:int(q.lv,0,2)??0,bi:int(q.bi,-1,500)??-1};};
        const start=point(p.start),end=point(p.end);if(!start||!end||start.lv!==end.lv||(start.lv&&start.bi!==end.bi))return;
        const length=Math.hypot(end.x-start.x,end.y-start.y);if(length<180)return;
        m.objective={start,end,x:start.x,y:start.y,progress:0,length,paused:true,lastTick:Date.now()};
        io.to(m.room).emit("objective-state",{mode:"convoy",convoy:m.objective});
      }else if(m.mode==="data"&&Array.isArray(p.chips)&&p.chips.length===3&&Array.isArray(p.bases)&&p.bases.length===2&&m.players.get(socket.id)?.teamId===0){
        const chips=p.chips.map((q,i)=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;return{id:"data-"+i,x,y,lv:int(q.lv,0,2)??0,bi:int(q.bi,-1,500)??-1,takenBy:null};});
        const bases=p.bases.map(q=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;return{x,y,lv:int(q.lv,0,2)??0,bi:int(q.bi,-1,500)??-1};});
        if(chips.some(q=>!q)||bases.some(q=>!q))return;
        m.objective={chips,collected:[0,0],bases,lastTick:Date.now()};
        io.to(m.room).emit("objective-state",{mode:"data",chips,collected:m.objective.collected,bases});
      }else if(m.mode==="ctf"&&Array.isArray(p.flags)&&p.flags.length===2&&m.players.get(socket.id)?.teamId===0){
        const flags=p.flags.map((q,i)=>{if(!q)return null;const x=num(q.x,0,5000),y=num(q.y,0,5000);if(x===null||y===null)return null;const lv=int(q.lv,0,2)??0,bi=int(q.bi,-1,500)??-1;return{team:i,home:{x,y,lv,bi},x,y,lv,bi,carrier:null,dropped:false};});
        if(flags.some(q=>!q))return;
        m.objective={flags,scores:[0,0],lastTick:Date.now()};io.to(m.room).emit("objective-state",{mode:"ctf",flags,scores:[0,0]});
      }
    });
    socket.on("dead", p => {
      if (!allow()) return;
      const m = cur(); if (!m) return;
      const me = m.players.get(socket.id); if (!me || !me.alive) return;
      me.alive = false; me.downed = false;
      if (me.bleedTimer) clearTimeout(me.bleedTimer); me.bleedTimer = null;
      const by = p && typeof p.b === "string" && p.b !== socket.id && m.players.has(p.b) ? p.b : null;
      me.streakScore=0;me.streakReady=[];me.streakUsed=[];io.to(me.id).emit('streak-state',{score:0,ready:[],used:[]});
      const dr = [];
      if (p && Array.isArray(p.dr)) for (const d of p.dr.slice(0, 4)) {
        if (!d || !LOOT.has(d.k) || !ID_RE.test(String(d.id))) continue;
        const x = num(d.x, -1e4, 1e5), y = num(d.y, -1e4, 1e5); if (x === null || y === null) continue;
        dr.push({ x, y, k: d.k, lv: Number(d.lv) || 0, bi: int(d.bi, -1, 500) ?? -1, id: String(d.id) });
      }
      if(m.mode==="extraction"&&m.objective&&m.objective.carrier===socket.id){m.objective.carrier=null;m.objective.carrierTeam=null;m.objective.item.x=me.x;m.objective.item.y=me.y;m.objective.item.lv=me.lv;m.objective.item.bi=me.bi;m.objective.timer=0;io.to(m.room).emit("objective-state",{mode:"extraction",extraction:m.objective});}
      if(m.mode==="ctf"&&m.objective&&Array.isArray(m.objective.flags)){for(const flag of m.objective.flags)if(flag.carrier===socket.id){flag.carrier=null;flag.x=me.x;flag.y=me.y;flag.lv=me.lv;flag.bi=me.bi;flag.dropped=true;}io.to(m.room).emit("objective-state",{mode:"ctf",flags:m.objective.flags,scores:m.objective.scores});}
      if (m.mode === "confirmed" && Number.isFinite(me.x) && Number.isFinite(me.y)) {
        const tagId = ("tag_" + socket.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
        m.objectiveLoot.set(tagId, me.teamId);
        dr.push({ x: me.x, y: me.y, k: "dogtag", lv: me.lv, bi: me.bi, id: tagId, teamId: me.teamId });
      }
      io.to(m.room).emit("dead", { i: socket.id, b: by, dr });
      if (m.mode === "domination" && m.objective) {
        if (by) { const killer=m.players.get(by); if (killer && Number.isInteger(killer.teamId)) m.objective.scores[killer.teamId]=Math.min(100,(m.objective.scores[killer.teamId]||0)+2); }
        const winnerTeam=m.objective.scores[0]>=100?0:m.objective.scores[1]>=100?1:null;
        if(winnerTeam!==null){m.over=true;emitMatchEnd(m,{w:null,team:winnerTeam,reason:"domination-score"});const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();return;}
        setTimeout(()=>{
          const current=matches.get(m.id),player=current&&current.players.get(socket.id);
          if(!current||current.over||!player||player.left)return;
          player.alive=true;player.downed=false;player.bleedTimer=null;
          const angle=Math.random()*Math.PI*2,dist=100+Math.random()*100;
          player.x=Math.max(40,Math.min(4960,(player.x||2500)+Math.cos(angle)*dist));
          player.y=Math.max(40,Math.min(4960,(player.y||2500)+Math.sin(angle)*dist));player.moveAt=Date.now();
          io.to(current.room).emit("domination-respawn",{i:socket.id,x:player.x,y:player.y,lv:player.lv||0,bi:player.bi??-1});
        },1800);
        io.to(m.room).emit("objective-state",{mode:"domination",points:m.objective.points,scores:m.objective.scores});
      }
      if ((m.mode === "gun" || m.mode === "team-gun") && by) {
        const killer = m.players.get(by);
        if (killer && killer.alive && (m.mode !== "team-gun" || killer.teamId !== me.teamId)) {
          killer.gunStage = (killer.gunStage || 0) + 1;
          io.to(m.room).emit("gun-game-progress", { i: killer.id, s: killer.gunStage });
          if (killer.gunStage >= (m.mode === "team-gun" ? 9 : 10)) {
            m.over = true;
            emitMatchEnd(m, m.mode === "team-gun" ? { w: killer.id, team: killer.teamId, reason: "team-gun-finished" } : { w: killer.id });
            const timer = setTimeout(() => matches.delete(m.id), 60000); if (timer.unref) timer.unref();
            return;
          }
        }
      }
      if (m.mode === "team-deathmatch" || m.mode === "team-gun") {
        const killer = by && m.players.get(by);
        if (killer && killer.teamId !== me.teamId && m.mode === "team-deathmatch") {
          m.objectiveScores[killer.teamId] = (m.objectiveScores[killer.teamId] || 0) + 1;
          io.to(m.room).emit("team-score", { mode:m.mode, scores:m.objectiveScores });
          if (m.objectiveScores[killer.teamId] >= 50) { m.over=true; emitMatchEnd(m,{w:killer.id,team:killer.teamId,reason:"team-score"}); const timer=setTimeout(()=>matches.delete(m.id),60000);if(timer.unref)timer.unref();return; }
        }
        setTimeout(() => {
          const current=matches.get(m.id), player=current&&current.players.get(socket.id);
          if(!current||current.over||!player||player.left)return;
          player.alive=true;player.downed=false;player.bleedTimer=null;
          const angle=Math.random()*Math.PI*2,dist=100+Math.random()*100;
          player.x=Math.max(40,Math.min(4960,(player.x||2500)+Math.cos(angle)*dist));
          player.y=Math.max(40,Math.min(4960,(player.y||2500)+Math.sin(angle)*dist));player.moveAt=Date.now();
          io.to(current.room).emit("team-respawn",{i:socket.id,x:player.x,y:player.y,lv:player.lv||0,bi:player.bi??-1});
        },1800);
      }
      checkEnd(m);
    });
    socket.on("stop-watching", () => { const id=socket.data.watching, m=id&&matches.get(id); if(m)socket.leave(m.room); socket.data.watching=null; });
    socket.on("leave-match", () => leaveMatch(socket));
    socket.on("disconnect", () => {
      { const key=socket.data.accountSocketKey || accountKey; if(key){const set=accountSockets.get(key);if(set){set.delete(socket);if(!set.size)accountSockets.delete(key);}} }
      if(socket.data.watching){const m=matches.get(socket.data.watching);if(m)socket.leave(m.room);socket.data.watching=null;}
      online = Math.max(0, online - 1); io.emit("pop", { n: online });
      const i = queue.indexOf(socket); if (i >= 0) { queue.splice(i, 1); qUpdate(); }
      leaveParty(socket, true); leaveMatch(socket);
    });
  });

  return { stats: () => ({ online, queue: queue.length, parties: parties.size, matches: matches.size }) };
};
