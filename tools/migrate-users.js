"use strict";

const fs = require("node:fs");
const path = require("node:path");

const sourceFile = path.resolve(process.argv[2] || process.env.USERS_FILE || path.join(__dirname, "..", "data", "users.json"));
const supabaseUrl = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const dryRun = process.argv.includes("--dry-run");

function fail(message) {
  console.error("[migration utilisateurs] " + message);
  process.exitCode = 1;
}

async function main() {
  if (!supabaseUrl || !serviceKey) throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être configurées.");
  const parsedUrl = new URL(supabaseUrl);
  if (parsedUrl.protocol !== "https:" && parsedUrl.hostname !== "localhost") throw new Error("SUPABASE_URL doit utiliser HTTPS.");
  if (!fs.existsSync(sourceFile)) throw new Error("Fichier source introuvable : " + sourceFile + ". Passe son chemin en argument ou définis USERS_FILE.");
  const raw = JSON.parse(fs.readFileSync(sourceFile, "utf8"));
  if (!Array.isArray(raw)) throw new Error("Le fichier source doit contenir un tableau de comptes.");

  const rows = [];
  const seen = new Set();
  for (const user of raw) {
    if (!user || typeof user !== "object") continue;
    const username = String(user.username || "").trim();
    const usernameKey = String(user.usernameKey || username.toLowerCase()).trim().toLowerCase();
    const salt = String(user.salt || "");
    const passwordHash = String(user.passwordHash || "");
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || usernameKey !== username.toLowerCase()) continue;
    if (!/^[a-f0-9]{32}$/i.test(salt) || !/^[a-f0-9]{128}$/i.test(passwordHash)) continue;
    if (seen.has(usernameKey)) continue;
    seen.add(usernameKey);
    rows.push({
      username, username_key: usernameKey, salt, password_hash: passwordHash,
      data: user.data && typeof user.data === "object" && !Array.isArray(user.data) ? user.data : {},
      ...(user.lastSeenAt && !Number.isNaN(Date.parse(user.lastSeenAt)) ? { last_seen_at: new Date(user.lastSeenAt).toISOString() } : {})
    });
  }
  if (!rows.length) throw new Error("Aucun compte valide à migrer. Aucun changement effectué.");
  console.log("[migration utilisateurs] " + rows.length + " compte(s) valide(s) détecté(s).");
  if (dryRun) { console.log("[migration utilisateurs] simulation : aucune donnée envoyée."); return; }

  let sent = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const batch = rows.slice(i, i + 100);
    const url = supabaseUrl + "/rest/v1/zm_users?on_conflict=username_key";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal"
      },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error("Supabase a refusé le lot " + (Math.floor(i / 100) + 1) + " (HTTP " + response.status + "). " + detail.slice(0, 500));
    }
    sent += batch.length;
  }
  console.log("[migration utilisateurs] terminé : " + sent + " compte(s) traité(s). Les comptes déjà présents dans Supabase ont été conservés.");
}

main().catch(error => fail(error.message || String(error)));
