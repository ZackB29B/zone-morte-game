const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { promisify } = require("util");
const { Server } = require("socket.io");

const app = express();
const httpServer = http.createServer(app);
const NATIVE_ORIGINS = new Set(["capacitor://localhost", "https://localhost", "http://localhost"]);
const io = new Server(httpServer, {
  pingInterval: 25000, pingTimeout: 60000,
  cors: { origin: (origin, cb) => cb(null, !origin || NATIVE_ORIGINS.has(origin)), credentials: true }
});
const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, "public");
const dataDir = process.env.AUTH_DATA_DIR || path.join(__dirname, "data");
const usersFile = path.join(dataDir, "users.json");
const scrypt = promisify(crypto.scrypt);

app.use(express.json({ limit: "10kb" }));

// CORS limité à l'origine locale de l'application Capacitor. Le site Chrome reste same-origin.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && NATIVE_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

// Stockage Supabase (prioritaire). En développement sans variables, conserve le
// mode fichier local pour ne pas bloquer le lancement du jeu.
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
let users = new Map();
try {
  const saved = JSON.parse(fs.readFileSync(usersFile, "utf8"));
  if (Array.isArray(saved)) users = new Map(saved.map(user => [user.usernameKey, user]));
} catch (error) {
  if (error.code !== "ENOENT") console.error("Impossible de lire l'ancienne base locale:", error.message);
}
let usersWriteQueue = Promise.resolve();
function persistUsers() {
  // Une écriture échouée ne doit pas bloquer définitivement toutes les sauvegardes suivantes.
  usersWriteQueue = usersWriteQueue.catch(() => {}).then(async () => {
    await fs.promises.mkdir(dataDir, { recursive: true });
    const temp = usersFile + ".tmp";
    await fs.promises.writeFile(temp, JSON.stringify([...users.values()]), { mode: 0o600 });
    await fs.promises.rename(temp, usersFile);
  });
  return usersWriteQueue;
}
async function supabaseRequest(table, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}${options.query || ""}`, {
    method: options.method || "GET",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(options.prefer ? { Prefer: options.prefer } : {})
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    signal: AbortSignal.timeout(12000)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || `Supabase HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}
async function findUser(usernameKey) {
  if (!useSupabase) return users.get(usernameKey) || null;
  const rows = await supabaseRequest("zm_users", { query: `?select=username,username_key,salt,password_hash,data&username_key=eq.${encodeURIComponent(usernameKey)}&limit=1` });
  const row = rows && rows[0];
  return row ? { username: row.username, usernameKey: String(row.username_key || row.username || "").toLowerCase(), salt: row.salt, passwordHash: row.password_hash, data: row.data || {} } : null;
}
async function findUserByUsername(username) {
  const key = String(username || "").trim().toLowerCase();
  if (!key) return null;
  const exact = await findUser(key);
  if (exact) return exact;
  if (!useSupabase) return null;
  // Comptes dont username_key est vide / différent : recherche insensible à la casse
  // sur username_key ET username (les _ sont échappés, sinon ils agissent comme jokers).
  const pat = key.replace(/[\\%_]/g, m => "\\" + m);
  const params = new URLSearchParams({ select: "username,username_key,salt,password_hash,data", or: `(username_key.ilike.${pat},username.ilike.${pat})`, limit: "5" });
  const rows = await supabaseRequest("zm_users", { query: `?${params.toString()}` });
  const row = (Array.isArray(rows) ? rows : []).find(r => String(r.username_key || "").toLowerCase() === key || String(r.username || "").toLowerCase() === key);
  return row ? { username: row.username, usernameKey: String(row.username_key || row.username || "").toLowerCase(), salt: row.salt, passwordHash: row.password_hash, data: row.data || {} } : null;
}
async function createUser(user) {
  if (!useSupabase) {
    if (users.has(user.usernameKey)) return false;
    users.set(user.usernameKey, user);
    await persistUsers();
    return true;
  }
  try {
    await supabaseRequest("zm_users", { method: "POST", prefer: "return=minimal", body: {
      username: user.username, username_key: user.usernameKey, salt: user.salt,
      password_hash: user.passwordHash, data: user.data
    }});
    return true;
  } catch (error) {
    if (error.status === 409) return false;
    throw error;
  }
}
async function saveUserData(usernameKey, data) {
  if (!useSupabase) {
    const user = users.get(usernameKey);
    if (!user) return false;
    user.data = data;
    await persistUsers();
    return true;
  }
  await supabaseRequest("zm_users", { method: "PATCH", query: `?username_key=eq.${encodeURIComponent(usernameKey)}`, prefer: "return=minimal", body: { data } });
  return true;
}
if (useSupabase) console.log("Stockage des comptes activé : Supabase.");
else console.warn("Supabase non configuré : stockage local temporaire. Configure SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sur Render.");

// Sessions opaques conservées en mémoire (une relance du serveur déconnecte les comptes).
const sessions = new Map();
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const authAttempts = new Map();
function getCookie(req, name) {
  const entry = (req.headers.cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}
function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production";
  const flags = secure ? "; Secure; SameSite=None" : "; SameSite=Lax";
  res.setHeader("Set-Cookie", `zm_session=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_MS / 1000)}${flags}`);
}
function currentUser(req) {
  const token = getCookie(req, "zm_session");
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) { sessions.delete(token); return null; }
  if (String(session.username || "").toLowerCase() !== ADMIN_USERNAME) return null;
  return session.username;
}
function authRateLimited(req) {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  let item = authAttempts.get(ip);
  if (!item || item.until <= now) item = { count: 0, until: now + 15 * 60 * 1000 };
  item.count++;
  authAttempts.set(ip, item);
  return item.count > 20;
}
function issueSession(res, username) {
  const token = crypto.randomBytes(32).toString("base64url");
  sessions.set(token, { username, expiresAt: Date.now() + SESSION_MS });
  setSessionCookie(res, token);
}

app.post("/api/auth/register", async (req, res) => {
  try {
    if (authRateLimited(req)) return res.status(429).json({ error: "Trop de tentatives. Réessaie dans quelques minutes." });
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const confirmPassword = typeof req.body.confirmPassword === "string" ? req.body.confirmPassword : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Le pseudo doit contenir 3 à 20 caractères (lettres, chiffres ou _)." });
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 128) return res.status(400).json({ error: "Le mot de passe doit contenir entre 8 et 128 caractères." });
    if (password !== confirmPassword) return res.status(400).json({ error: "Les mots de passe ne correspondent pas." });
    const usernameKey = username.toLowerCase();
    if (usernameKey !== String(process.env.ADMIN_USERNAME || "ZackB29B").trim().toLowerCase()) return res.status(403).json({ error: "RIVERS est actuellement réservé au propriétaire." });
    if (await findUser(usernameKey)) return res.status(409).json({ error: "Ce pseudo est déjà utilisé." });
    const salt = crypto.randomBytes(16);
    const passwordHash = await scrypt(password, salt, 64);
    const user = {
      username, usernameKey, salt: salt.toString("hex"), passwordHash: passwordHash.toString("hex"),
      data: { weapons: { pistol: 1 }, unlocked: { pistol: true }, loadout: 'pistol', loadoutSlots: ['pistol'], xp: 0, games: 0, wins: 0, kills: 0 }
    };
    if (!(await createUser(user))) return res.status(409).json({ error: "Ce pseudo est déjà utilisé." });
    issueSession(res, username);
    res.status(201).json({ username });
  } catch (error) {
    console.error("Erreur inscription:", error);
    res.status(500).json({ error: "Impossible de créer le compte pour le moment. Vérifie la configuration Supabase." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    if (authRateLimited(req)) return res.status(429).json({ error: "Trop de tentatives. Réessaie dans quelques minutes." });
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (username.toLowerCase() !== String(process.env.ADMIN_USERNAME || "ZackB29B").trim().toLowerCase()) return res.status(403).json({ error: "RIVERS est actuellement réservé au propriétaire." });
    const user = await findUserByUsername(username);
    if (!user || Buffer.byteLength(password, "utf8") > 128) return res.status(401).json({ error: "Pseudo ou mot de passe incorrect." });
    const candidate = await scrypt(password, Buffer.from(user.salt, "hex"), 64);
    const expected = Buffer.from(user.passwordHash, "hex");
    if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
      return res.status(401).json({ error: "Pseudo ou mot de passe incorrect." });
    }
    issueSession(res, user.username);
    res.json({ username: user.username });
  } catch (error) {
    console.error("Erreur connexion:", error);
    res.status(500).json({ error: "Impossible de se connecter pour le moment." });
  }
});



app.get("/api/auth/me", (req, res) => {
  const username = currentUser(req);
  if (!username) return res.status(401).json({ error: "Non connecté." });
  res.json({ username });
});

app.post("/api/auth/logout", (req, res) => {
  sessions.delete(getCookie(req, "zm_session"));
  const secure = process.env.NODE_ENV === "production";
  const flags = secure ? "; Secure; SameSite=None" : "; SameSite=Lax";
  res.setHeader("Set-Cookie", `zm_session=; HttpOnly; Path=/; Max-Age=0${flags}`);
  res.json({ ok: true });
});

// Heartbeat de présence : le serveur vérifie le cookie de session, jamais un pseudo fourni par le navigateur.
app.post("/api/presence/heartbeat", async (req, res) => {
  try {
    const username = currentUser(req);
    if (!username) return res.status(401).json({ error: "Non connecté." });
    const usernameKey = String(username).toLowerCase();
    const seenAt = new Date().toISOString();
    if (useSupabase) {
      await supabaseRequest("zm_users", { method: "PATCH", query: `?username_key=eq.${encodeURIComponent(usernameKey)}`, prefer: "return=minimal", body: { last_seen_at: seenAt } });
    } else {
      const user = users.get(usernameKey);
      if (!user) return res.status(404).json({ error: "Compte introuvable." });
      user.lastSeenAt = seenAt;
      await persistUsers();
    }
    res.json({ ok: true, lastSeenAt: seenAt });
  } catch (error) {
    console.error("Erreur heartbeat présence:", error);
    res.status(500).json({ error: "Impossible de mettre à jour la présence." });
  }
});


// --- Administration sécurisée : les actions sensibles sont toujours validées côté serveur.
const ADMIN_USERNAME = String(process.env.ADMIN_USERNAME || "ZackB29B").trim().toLowerCase();
const ADMIN_WEAPONS = new Set([
  "pistol","pistol_mk2","pistol_heavy","pistol_silenced","rifle","rifle_burst","rifle_scar","rifle_aug","rifle_lmg",
  "smg_vector","smg_mp5","shotgun","shotgun_auto","shotgun_slug","shotgun_tactical","sniper","sniper_heavy","dmr_scout","sniper_dragunov","pistol_glock18","smg_p90","rifle_hk416","shotgun_rem870","special_rpg","special_crossbow","special_grenadelauncher","special_barrett","special_benelli","special_minimi"
]);
function isAdminRequest(req) {
  const username = currentUser(req);
  return Boolean(username && username.toLowerCase() === ADMIN_USERNAME);
}
function requireAdmin(req, res) {
  if (!currentUser(req)) { res.status(401).json({ error: "Connecte-toi pour accéder à l’administration." }); return false; }
  if (!isAdminRequest(req)) { res.status(403).json({ error: "Accès réservé à l’administrateur." }); return false; }
  return true;
}
function revokeUserSessions(username) {
  const key = String(username || "").toLowerCase();
  let count = 0;
  for (const [token, session] of sessions.entries()) {
    if (String(session.username || "").toLowerCase() === key) { sessions.delete(token); count++; }
  }
  return count;
}
async function listAllUsers() {
  if (!useSupabase) return [...users.values()];
  const rows = await supabaseRequest("zm_users", { query: "?select=username,username_key,data,last_seen_at&order=username.asc&limit=1000" });
  return (Array.isArray(rows) ? rows : []).map(row => ({
    username: row.username, usernameKey: String(row.username_key || row.username || "").toLowerCase(), data: row.data || {}, lastSeenAt: row.last_seen_at || null
  }));
}
app.get("/api/admin/me", (req, res) => res.json({ isAdmin: isAdminRequest(req) }));
app.get("/api/admin/users", async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;
    const all = await listAllUsers();
    const now = Date.now();
    const result = all.map(user => {
      const data = user.data || {};
      const seenAt = Date.parse(user.lastSeenAt || "");
      return {
        username: user.username,
        online: Number.isFinite(seenAt) && seenAt <= now + 30000 && now - seenAt <= 35000,
        xp: Math.max(0, Number(data.xp) || 0), games: Math.max(0, Number(data.games) || 0),
        wins: Math.max(0, Number(data.wins) || 0),
        weapons: Object.keys(data.unlocked || {}).filter(id => data.unlocked[id] && ADMIN_WEAPONS.has(id))
      };
    }).sort((a,b) => a.username.localeCompare(b.username));
    res.json({ users: result });
  } catch (error) {
    console.error("Erreur liste admin:", error);
    res.status(500).json({ error: "Impossible de charger les comptes." });
  }
});
app.post("/api/admin/user", async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Pseudo invalide." });
    const target = await findUserByUsername(username);
    if (!target) return res.status(404).json({ error: "Compte introuvable." });
    const data = { ...(target.data || {}) };
    if (req.body.action === "set-xp") {
      const xp = Number(req.body.xp);
      if (!Number.isSafeInteger(xp) || xp < 0 || xp > 100000000) return res.status(400).json({ error: "Valeur XP invalide." });
      data.xp = xp;
    } else if (req.body.action === "weapon") {
      const weaponId = String(req.body.weaponId || ""), operation = req.body.operation;
      if (!ADMIN_WEAPONS.has(weaponId) || !["add","remove"].includes(operation)) return res.status(400).json({ error: "Action d’arme invalide." });
      data.weapons = { ...(data.weapons || { pistol: 1 }) };
      data.unlocked = { pistol: true, ...(data.unlocked || {}) };
      data.loadoutSlots = Array.isArray(data.loadoutSlots) ? [...data.loadoutSlots] : ["pistol"];
      if (operation === "add") {
        data.weapons[weaponId] = Math.max(0, Number(data.weapons[weaponId]) || 0) + 1;
        data.unlocked[weaponId] = true;
        if (!data.loadoutSlots.includes(weaponId) && data.loadoutSlots.length < 6) data.loadoutSlots.push(weaponId);
      } else {
        delete data.weapons[weaponId];
        if (weaponId !== "pistol") delete data.unlocked[weaponId];
        data.loadoutSlots = data.loadoutSlots.filter(id => id !== weaponId);
        if (data.loadout === weaponId) data.loadout = "pistol";
      }
    } else return res.status(400).json({ error: "Action inconnue." });
    await saveUserData(target.usernameKey, data);
    res.json({ ok: true });
  } catch (error) {
    console.error("Erreur modification admin:", error);
    res.status(500).json({ error: "Impossible de modifier ce compte." });
  }
});
app.post("/api/admin/reset-password", async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Pseudo invalide." });
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 128) return res.status(400).json({ error: "Le mot de passe doit contenir entre 8 et 128 octets." });
    const target = await findUserByUsername(username);
    if (!target) return res.status(404).json({ error: "Compte introuvable." });
    const salt = crypto.randomBytes(16), passwordHash = await scrypt(password, salt, 64);
    if (!useSupabase) {
      const stored = users.get(target.usernameKey);
      if (!stored) return res.status(404).json({ error: "Compte introuvable." });
      stored.salt = salt.toString("hex"); stored.passwordHash = passwordHash.toString("hex");
      await persistUsers();
    } else {
      await supabaseRequest("zm_users", {
        method: "PATCH", query: `?username_key=eq.${encodeURIComponent(target.usernameKey)}`,
        prefer: "return=minimal", body: { salt: salt.toString("hex"), password_hash: passwordHash.toString("hex") }
      });
    }
    const revokedSessions = revokeUserSessions(target.username);
    res.json({ ok: true, revokedSessions });
  } catch (error) {
    console.error("Erreur réinitialisation mot de passe admin:", error);
    res.status(500).json({ error: "Impossible de réinitialiser ce mot de passe." });
  }
});
app.post("/api/admin/delete", async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Pseudo invalide." });
    const target = await findUserByUsername(username);
    if (!target) return res.status(404).json({ error: "Compte introuvable." });
    if (target.usernameKey === ADMIN_USERNAME) return res.status(403).json({ error: "Le compte administrateur principal est protégé." });
    if (!useSupabase) { users.delete(target.usernameKey); await persistUsers(); }
    else await supabaseRequest("zm_users", { method: "DELETE", query: `?username_key=eq.${encodeURIComponent(target.usernameKey)}`, prefer: "return=minimal" });
    revokeUserSessions(target.username);
    res.json({ ok: true });
  } catch (error) {
    console.error("Erreur suppression compte admin:", error);
    res.status(500).json({ error: "Impossible de supprimer ce compte." });
  }
});

// --- Social : recherche de pseudos et demandes d'amis stockées dans les données du compte ---
function socialFor(user) {
  const raw = user.data && user.data.social && typeof user.data.social === "object" ? user.data.social : {};
  return {
    friends: Array.isArray(raw.friends) ? raw.friends : [],
    incoming: Array.isArray(raw.incoming) ? raw.incoming : [],
    outgoing: Array.isArray(raw.outgoing) ? raw.outgoing : []
  };
}
async function saveSocial(user, social) {
  const data = { ...(user.data || {}), social };
  await saveUserData(user.usernameKey, data);
  user.data = data;
}
function socialUser(req) {
  const username = currentUser(req);
  return username ? findUser(username.toLowerCase()) : null;
}
app.get("/api/social/search", async (req, res) => {
  try {
    const me = await socialUser(req);
    if (!me) return res.status(401).json({ error: "Connecte-toi pour utiliser le social." });
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const q = rawQ.replace(/[^a-z0-9_]/g, "");
    if (q.length < 2) return res.json({ results: [] });
    if (q.length > 20) return res.status(400).json({ error: "Pseudo trop long." });
    const mine = socialFor(me);
    let matches;
    if (useSupabase) {
      // Recherche directe dans Supabase par pseudo normalisé, insensible à la casse.
      const params = new URLSearchParams({
        select: "username,username_key",
        or: `(username_key.ilike.*${q}*,username.ilike.*${q}*)`,
        limit: "30"
      });
      const rows = await supabaseRequest("zm_users", { query: `?${params.toString()}` });
      const seen = new Set();
      matches = (Array.isArray(rows) ? rows : []).map(row => ({
        username: row.username,
        usernameKey: String(row.username_key || row.username || "").toLowerCase()
      })).filter(u => u.username && u.usernameKey && !seen.has(u.usernameKey) && seen.add(u.usernameKey));
    } else {
      matches = [...users.values()].map(u => ({ username: u.username, usernameKey: String(u.usernameKey || u.username || "").toLowerCase() }))
        .filter(u => u.username && u.usernameKey.includes(q));
    }
    const results = matches.filter(u => u.usernameKey !== me.usernameKey).slice(0, 15).map(u => ({
      username: u.username,
      status: mine.friends.includes(u.usernameKey) ? "friend" : mine.outgoing.includes(u.usernameKey) ? "pending" : mine.incoming.includes(u.usernameKey) ? "incoming" : "none"
    }));
    res.json({ results });
  } catch (error) {
    console.error("Erreur recherche sociale:", error);
    res.status(500).json({ error: "Recherche impossible pour le moment." });
  }
});
app.get("/api/social/requests", async (req, res) => {
  try {
    const me = await socialUser(req);
    if (!me) return res.status(401).json({ error: "Connecte-toi pour utiliser le social." });
    const s = socialFor(me);
    // Même hors ligne, les demandes restent sauvegardées dans la ligne du compte.
    // Si le nom d'un compte ne se résout pas, renvoie la clé enregistrée plutôt que undefined.
    const names = async keys => (await Promise.all(keys.map(async key => {
      const account = await findUser(String(key || "").toLowerCase());
      return account && account.username ? account.username : String(key || "");
    }))).filter(Boolean);
    res.json({ friends: await names(s.friends), incoming: await names(s.incoming), outgoing: await names(s.outgoing) });
  } catch (error) { console.error("Erreur demandes sociales:", error); res.status(500).json({ error: "Impossible de charger tes demandes." }); }
});
app.post("/api/social/request", async (req, res) => {
  try {
    const me = await socialUser(req);
    if (!me) return res.status(401).json({ error: "Connecte-toi pour utiliser le social." });
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Pseudo invalide." });
    const target = await findUserByUsername(username);
    if (!target) return res.status(404).json({ error: "Aucun compte avec ce pseudo." });
    if (target.usernameKey === me.usernameKey) return res.status(400).json({ error: "Tu ne peux pas t'ajouter toi-même." });
    const mine = socialFor(me), theirs = socialFor(target);
    if (mine.friends.includes(target.usernameKey)) return res.status(409).json({ error: "Ce joueur est déjà ton ami." });
    if (mine.outgoing.includes(target.usernameKey)) return res.status(409).json({ error: "Une demande est déjà en attente." });
    if (mine.incoming.includes(target.usernameKey)) return res.status(409).json({ error: "Ce joueur t'a déjà envoyé une demande : accepte-la dans Demandes reçues." });
    mine.outgoing.push(target.usernameKey); theirs.incoming.push(me.usernameKey);
    await saveSocial(me, mine); await saveSocial(target, theirs);
    res.status(201).json({ ok: true });
  } catch (error) { console.error("Erreur envoi demande:", error); res.status(500).json({ error: "Impossible d'envoyer la demande." }); }
});
app.post("/api/social/respond", async (req, res) => {
  try {
    const me = await socialUser(req);
    if (!me) return res.status(401).json({ error: "Connecte-toi pour utiliser le social." });
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const target = await findUserByUsername(username);
    if (!target || target.usernameKey === me.usernameKey) return res.status(404).json({ error: "Demande introuvable." });
    const mine = socialFor(me), theirs = socialFor(target);
    if (!mine.incoming.includes(target.usernameKey)) return res.status(404).json({ error: "Cette demande n'est plus disponible." });
    mine.incoming = mine.incoming.filter(k => k !== target.usernameKey);
    theirs.outgoing = theirs.outgoing.filter(k => k !== me.usernameKey);
    if (req.body.accept === true) { mine.friends.push(target.usernameKey); theirs.friends.push(me.usernameKey); }
    await saveSocial(me, mine); await saveSocial(target, theirs);
    res.json({ ok: true, accepted: req.body.accept === true });
  } catch (error) { console.error("Erreur réponse demande:", error); res.status(500).json({ error: "Impossible de traiter la demande." }); }
});

// --- Codes de récompense : gérés côté serveur, une utilisation par compte et par code ---
const REWARD_CODES = ['ANIEL26', 'ZONE26', 'DROP2026'];
const RANDOM_REWARD_POOL = ['pistol_mk2', 'pistol_heavy', 'pistol_silenced', 'smg_vector', 'smg_mp5', 'rifle', 'rifle_burst', 'rifle_scar', 'rifle_aug', 'shotgun', 'shotgun_auto', 'shotgun_slug', 'shotgun_tactical', 'dmr_scout', 'sniper', 'sniper_dragunov'];
const BOSS_REWARD_CODE = 'BOSS26';
const BOSS_REWARD_USER = 'zackb29b';
app.post('/api/redeem-code', async (req, res) => {
  try {
    const username = currentUser(req);
    if (!username) return res.status(401).json({ error: 'Connecte-toi pour utiliser un code.' });
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const isBoss = code === BOSS_REWARD_CODE;
    if (!REWARD_CODES.includes(code) && !isBoss) return res.status(400).json({ error: 'Code invalide.' });
    if (isBoss && username.toLowerCase() !== BOSS_REWARD_USER) return res.status(403).json({ error: 'Ce code est réservé au compte ZackB29B.' });
    const user = await findUser(username.toLowerCase());
    if (!user) return res.status(404).json({ error: 'Compte introuvable.' });
    const data = user.data || {};
    const redeemed = Array.isArray(data.redeemedCodes) ? data.redeemedCodes : [];
    if (redeemed.includes(code)) return res.status(409).json({ error: 'Tu as déjà utilisé ce code.' });
    const weaponId = isBoss ? 'sniper_heavy' : RANDOM_REWARD_POOL[crypto.randomInt(RANDOM_REWARD_POOL.length)];
    const weapons = { ...(data.weapons || { pistol: 1 }) };
    const unlocked = { pistol: true, ...(data.unlocked || {}) };
    const slots = Array.isArray(data.loadoutSlots) ? [...data.loadoutSlots] : ['pistol'];
    weapons[weaponId] = (weapons[weaponId] || 0) + 1;
    unlocked[weaponId] = true;
    if (!slots.includes(weaponId) && slots.length < 6) slots.push(weaponId);
    const updated = { ...data, weapons, unlocked, loadoutSlots: slots.slice(0, 6), loadout: data.loadout || 'pistol', redeemedCodes: [...redeemed, code] };
    await saveUserData(username.toLowerCase(), updated);
    res.json({ ok: true, code, weaponId, message: isBoss ? 'Récompense spéciale accordée !' : 'Code validé : arme débloquée !', data: updated });
  } catch (error) {
    console.error('Erreur code récompense:', error);
    res.status(500).json({ error: 'Impossible de valider le code pour le moment.' });
  }
});

// --- Synchronisation des données de jeu utilisateur ---
app.get("/api/user/data", async (req, res) => {
  try {
    const username = currentUser(req);
    if (!username) return res.status(401).json({ error: "Non connecté." });
    const user = await findUser(username.toLowerCase());
    res.json(user ? (user.data || { weapons: { pistol: 1 }, unlocked: { pistol: true }, loadout: 'pistol', loadoutSlots: ['pistol'], xp: 0, games: 0, wins: 0, kills: 0 }) : {});
  } catch (error) {
    console.error("Erreur lecture progression:", error);
    res.status(500).json({ error: "Impossible de charger la progression." });
  }
});

app.post("/api/user/data", async (req, res) => {
  try {
    const username = currentUser(req);
    if (!username) return res.status(401).json({ error: "Non connecté." });
    const user = await findUser(username.toLowerCase());
    if (!user) return res.status(404).json({ error: "Utilisateur introuvable." });
    const bodyData = req.body;
    let data = user.data || { weapons: { pistol: 1 }, unlocked: { pistol: true }, loadout: 'pistol', loadoutSlots: ['pistol'], xp: 0, games: 0, wins: 0, kills: 0 };
    if (bodyData && typeof bodyData === "object" && !Array.isArray(bodyData)) {
      data = {
        ...(user.data || {}),
        weapons: (bodyData.weapons && typeof bodyData.weapons === "object" && !Array.isArray(bodyData.weapons)) ? bodyData.weapons : (data.weapons || { pistol: 1 }),
        unlocked: (bodyData.unlocked && typeof bodyData.unlocked === 'object' && !Array.isArray(bodyData.unlocked)) ? { pistol: true, ...bodyData.unlocked } : (data.unlocked || { pistol: true }),
        loadout: ['pistol', 'pistol_mk2', 'pistol_heavy', 'pistol_silenced', 'rifle', 'rifle_burst', 'rifle_scar', 'rifle_aug', 'rifle_lmg', 'smg_vector', 'smg_mp5', 'shotgun', 'shotgun_auto', 'shotgun_slug', 'shotgun_tactical', 'sniper', 'sniper_heavy', 'dmr_scout', 'sniper_dragunov', 'pistol_glock18', 'smg_p90', 'rifle_hk416', 'shotgun_rem870', 'special_rpg', 'special_crossbow', 'special_grenadelauncher', 'special_barrett', 'special_benelli', 'special_minimi'].includes(bodyData.loadout) ? bodyData.loadout : (data.loadout || 'pistol'),
        loadoutSlots: Array.isArray(bodyData.loadoutSlots) ? [...new Set(bodyData.loadoutSlots.filter(k => ['pistol', 'pistol_mk2', 'pistol_heavy', 'pistol_silenced', 'rifle', 'rifle_burst', 'rifle_scar', 'rifle_aug', 'rifle_lmg', 'smg_vector', 'smg_mp5', 'shotgun', 'shotgun_auto', 'shotgun_slug', 'shotgun_tactical', 'sniper', 'sniper_heavy', 'dmr_scout', 'sniper_dragunov', 'pistol_glock18', 'smg_p90', 'rifle_hk416', 'shotgun_rem870', 'special_rpg', 'special_crossbow', 'special_grenadelauncher', 'special_barrett', 'special_benelli', 'special_minimi'].includes(k)))].slice(0, 6) : (data.loadoutSlots || ['pistol']),
        xp: Number.isFinite(Number(bodyData.xp)) ? Math.max(0, Number(bodyData.xp)) : (data.xp || 0),
        games: Number.isFinite(Number(bodyData.games)) ? Math.max(0, Number(bodyData.games)) : (data.games || 0),
        wins: Number.isFinite(Number(bodyData.wins)) ? Math.max(0, Number(bodyData.wins)) : (data.wins || 0),
        kills: Number.isFinite(Number(bodyData.kills)) ? Math.max(0, Number(bodyData.kills)) : (data.kills || 0),
        agentId: typeof bodyData.agentId === 'string' && ['rook','viper','medic','bastion','spectre','muzzle','echo','anchor','flare','mender','cipher','drift','forge','medusa','volt','ranger','wraith','doc','titan','blitz','oracle','rivet','mako','suture','glitch','kestrel','onyx','bulwark','nova','atlas'].includes(bodyData.agentId) ? bodyData.agentId : (data.agentId || 'rook'),
        characterSkin: (['standard','desert','forest','elite'].includes(bodyData.characterSkin) || (['bp_urban','bp_hazmat','bp_shadow'].includes(bodyData.characterSkin) && Array.isArray(bodyData.battlePass?.cosmetics) && bodyData.battlePass.cosmetics.includes(bodyData.characterSkin))) ? bodyData.characterSkin : (data.characterSkin || 'standard'),
        weaponSkin: (['standard','cobalt','toxic','gold'].includes(bodyData.weaponSkin) || (['bp_retrovirus','bp_cryo','bp_apocalypse'].includes(bodyData.weaponSkin) && Array.isArray(bodyData.battlePass?.cosmetics) && bodyData.battlePass.cosmetics.includes(bodyData.weaponSkin))) ? bodyData.weaponSkin : (data.weaponSkin || 'standard'),
        weaponAttachments: (bodyData.weaponAttachments && typeof bodyData.weaponAttachments === 'object' && !Array.isArray(bodyData.weaponAttachments)) ? Object.fromEntries(Object.entries(bodyData.weaponAttachments).filter(([k,v]) => ['pistol','pistol_mk2','pistol_heavy','pistol_silenced','rifle','rifle_burst','rifle_scar','rifle_aug','rifle_lmg','smg_vector','smg_mp5','shotgun','shotgun_auto','shotgun_slug','shotgun_tactical','sniper','sniper_heavy','dmr_scout','sniper_dragunov'].includes(k) && Array.isArray(v)).map(([k,v]) => [k,[...new Set(v.filter(x => ['optic','suppressor','extended','grip','quickmag'].includes(x)))].slice(0,3)])) : (data.weaponAttachments || {}),
        battlePass: (bodyData.battlePass && typeof bodyData.battlePass === "object" && !Array.isArray(bodyData.battlePass)) ? { season: 'S1-2027', rankedFreeClaimed: Array.isArray(bodyData.battlePass.rankedFreeClaimed) ? [...new Set(bodyData.battlePass.rankedFreeClaimed.filter(n => Number.isInteger(n) && n >= 1 && n <= 30))] : [], xp: Math.max(0, Math.min(7500, Math.floor(Number(bodyData.battlePass.xp) || 0))), claimed: Array.isArray(bodyData.battlePass.claimed) ? [...new Set(bodyData.battlePass.claimed.filter(n => Number.isInteger(n) && n >= 1 && n <= 30))] : [], titles: Array.isArray(bodyData.battlePass.titles) ? [...new Set(bodyData.battlePass.titles.filter(x => typeof x === 'string').slice(0,30))] : [], cosmetics: Array.isArray(bodyData.battlePass.cosmetics) ? [...new Set(bodyData.battlePass.cosmetics.filter(x => ['bp_urban','bp_retrovirus','bp_hazmat','bp_cryo','bp_shadow','bp_apocalypse'].includes(x)))].slice(0,6) : [], chanceTokens: { unranked: Math.min(1,Math.max(0,Number(bodyData.battlePass.chanceTokens?.unranked)||0)), ranked: Math.min(1,Math.max(0,Number(bodyData.battlePass.chanceTokens?.ranked)||0)) }, chanceUnlocked: { unranked: !!bodyData.battlePass.chanceUnlocked?.unranked, ranked: !!bodyData.battlePass.chanceUnlocked?.ranked }, chanceClaimed: { unranked: Array.isArray(bodyData.battlePass.chanceClaimed?.unranked) ? [...new Set(bodyData.battlePass.chanceClaimed.unranked.filter(n => Number.isInteger(n) && n >= 1 && n <= 30))] : [], ranked: Array.isArray(bodyData.battlePass.chanceClaimed?.ranked) ? [...new Set(bodyData.battlePass.chanceClaimed.ranked.filter(n => Number.isInteger(n) && n >= 1 && n <= 30))] : [] } } : (data.battlePass || { season: 'S1-2026', xp: 0, claimed: [], titles: [], cosmetics: [] }),
        social: (user.data && user.data.social && typeof user.data.social === "object") ? user.data.social : (data.social || { friends: [], incoming: [], outgoing: [] }),
        redeemedCodes: Array.isArray(user.data && user.data.redeemedCodes) ? user.data.redeemedCodes : (Array.isArray(data.redeemedCodes) ? data.redeemedCodes : [])
      };
      data.loadoutSlots = data.loadoutSlots.filter(k => k === 'pistol' || (data.unlocked && data.unlocked[k]));
      if (!data.loadoutSlots.includes('pistol')) data.loadoutSlots.unshift('pistol');
      data.loadoutSlots = data.loadoutSlots.slice(0, 6);
      if (!data.unlocked || !data.unlocked[data.loadout]) data.loadout = data.loadoutSlots[0] || "pistol";
      data.unlocked = { pistol: true, ...data.unlocked };
      await saveUserData(username.toLowerCase(), data);
    }
    res.json({ ok: true, data });
  } catch (error) {
    console.error("Erreur sauvegarde progression:", error);
    res.status(500).json({ error: "Impossible de sauvegarder la progression." });
  }
});

// La page de jeu (public/index.html) et grenades.js sont servis tels quels : plus d'injection côté serveur.
app.use(express.static(publicDir));

app.get("/health", (_req, res) => res.json({ status: "ok", service: "jeu-multijoueur", pid: process.pid, online: typeof onlineApi !== "undefined" ? onlineApi.stats() : null }));

// Réponses API homogènes : JSON invalide, requête trop volumineuse, route inconnue et erreur inattendue.
app.use("/api", (req, res) => res.status(404).json({ error: "Route API introuvable." }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number(error && error.status) || (error && error.type === "entity.parse.failed" ? 400 : error && error.type === "entity.too.large" ? 413 : 500);
  const message = status === 400 ? "Requête JSON invalide." : status === 413 ? "Requête trop volumineuse." : status === 404 ? "Ressource introuvable." : status === 503 || status === 504 ? "Service temporairement indisponible." : "Erreur interne du serveur.";
  if (status >= 500) console.error("Erreur HTTP non gérée:", { path: req.path, method: req.method, message: error && error.message });
  if (req.path.startsWith("/api/") || req.path === "/api") return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  return res.status(status >= 400 && status < 600 ? status : 500).send(message);
});

// Structure : roomId -> Map(socketId -> données du joueur)
const rooms = new Map();
function cleanRoomId(value) {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return /^[a-zA-Z0-9_-]{1,32}$/.test(id) ? id : null;
}
function getRoomPlayers(roomId) {
  const room = rooms.get(roomId);
  return room ? Array.from(room.values()) : [];
}

const activeAccountSockets = new Map();
io.on("connection", socket => {
  const sessionToken = getCookie({ headers: socket.request.headers }, "zm_session");
  const activeSession = sessions.get(sessionToken);
  const activeUsername = activeSession && activeSession.expiresAt > Date.now() ? String(activeSession.username || "") : "";
  const activeKey = activeUsername.toLowerCase();
  if (activeKey) { if (!activeAccountSockets.has(activeKey)) activeAccountSockets.set(activeKey, new Set()); activeAccountSockets.get(activeKey).add(socket.id); }
  let currentRoom = null;
  socket.on("join-room", (rawRoomId, callback) => {
    const roomId = cleanRoomId(rawRoomId);
    if (!roomId) {
      if (typeof callback === "function") callback({ ok: false, error: "Identifiant de salon invalide." });
      return;
    }
    if (currentRoom) leaveCurrentRoom();
    if (!rooms.has(roomId)) rooms.set(roomId, new Map());
    const player = { id: socket.id, x: 100, y: 100 };
    rooms.get(roomId).set(socket.id, player);
    currentRoom = roomId;
    socket.join(roomId);
    if (typeof callback === "function") callback({ ok: true, playerId: socket.id, players: getRoomPlayers(roomId) });
    socket.to(roomId).emit("player-joined", player);
  });
  socket.on("player-move", position => {
    if (!currentRoom || !position || typeof position !== "object") return;
    const x = Number(position.x), y = Number(position.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 100000 || Math.abs(y) > 100000) return;
    const room = rooms.get(currentRoom), player = room && room.get(socket.id);
    if (!player) return;
    player.x = x; player.y = y;
    socket.to(currentRoom).emit("player-moved", { id: socket.id, x, y });
  });
  socket.on("leave-room", leaveCurrentRoom);
  function leaveCurrentRoom() {
    if (!currentRoom) return;
    const roomId = currentRoom, room = rooms.get(roomId);
    socket.leave(roomId);
    if (room) {
      room.delete(socket.id);
      socket.to(roomId).emit("player-left", { id: socket.id });
      if (room.size === 0) rooms.delete(roomId);
    }
    currentRoom = null;
  }
  socket.on("disconnect", () => {
    leaveCurrentRoom();
    if (activeKey) { const sockets = activeAccountSockets.get(activeKey); if (sockets) { sockets.delete(socket.id); if (!sockets.size) activeAccountSockets.delete(activeKey); } }
  });
});

// Mode en ligne : recherche de partie, salons entre amis, relais de partie (voir online.js).
// Si le joueur est connecté (cookie de session), son pseudo de compte est utilisé en ligne.
const onlineApi = require("./online")(io, {
  getAccount: socket => {
    const session = sessions.get(getCookie({ headers: socket.request.headers }, "zm_session"));
    return session && session.expiresAt > Date.now() ? session.username : null;
  },
  getRank: async username => {
    const user = await findUser(String(username || "").toLowerCase());
    return user && user.data && user.data.ranked ? user.data.ranked : { rating: 1000, games: 0, wins: 0 };
  },
  saveRank: async (username, ranked) => {
    const key = String(username || "").toLowerCase();
    const user = await findUser(key);
    if (!user) return false;
    await saveUserData(user.usernameKey, { ...(user.data || {}), ranked });
    return true;
  },
  getLeaderboard: async seasonId => {
    let rows = [];
    if (!useSupabase) rows = [...users.values()];
    else rows = await supabaseRequest("zm_users", { query: "?select=username,data&limit=1000" });
    return rows.map(u => ({ username: u.username, ranked: u.data && u.data.ranked || {} }))
      .filter(u => u.username && (seasonId ? u.ranked.seasonId === seasonId : true))
      .map(u => ({ username: String(u.username).slice(0, 16), rating: Math.max(0, Number(seasonId ? u.ranked.seasonRating : u.ranked.rating) || 0), games: Math.max(0, Number(u.ranked.games) || 0), wins: Math.max(0, Number(u.ranked.wins) || 0) }))
      .filter(u => u.rating > 0)
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins || a.username.localeCompare(b.username))
      .slice(0, 10);
  },
  areFriends: async (a, b) => {
    const ua = await findUser(String(a || "").toLowerCase()), ub = await findUser(String(b || "").toLowerCase());
    return !!(ua && ub && socialFor(ua).friends.includes(ub.usernameKey) && socialFor(ub).friends.includes(ua.usernameKey));
  }
});

httpServer.listen(PORT, "0.0.0.0", () => console.log(`Serveur multijoueur prêt sur le port ${PORT}`));