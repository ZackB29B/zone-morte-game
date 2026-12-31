// RIVERS — soldats humanoïdes riggés (GLB) + équipement arrondi fixé sur le squelette.
// Canvas isolé du renderer de la carte pour protéger le moteur historique.
//
// Modèle de base : public/models/Soldier.glb (personnage « Vanguard », rig Mixamo, exemple three.js r160).
// Bibliothèque three.js hébergée dans /vendor/three (MIT) : plus de dépendance à un CDN, chargement plus rapide.
import * as THREE from 'three';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '/vendor/three/examples/jsm/utils/SkeletonUtils.js';
(() => {
 const MODEL_URL = '/models/Soldier.glb?v=1', MESHY_URL = '/models/Soldier_meshy.glb?v=1';
 const s = { ready:false, failed:false, renderer:null, scene:null, camera:null, models:[], actors:new Map(), w:0, h:0, THREE, buildActor:null, tickActor:null };
 window.RIVERS_HUMANOIDS = s;

 // ---------- Identité visuelle des 30 opérateurs ----------
 const AGENT_IDS = ['rook','viper','medic','bastion','spectre','muzzle','echo','anchor','flare','mender','cipher','drift','forge','medusa','volt','ranger','wraith','doc','titan','blitz','oracle','rivet','mako','suture','glitch','kestrel','onyx','bulwark','nova','atlas'];
 // Teinte de tenue (multiplie la texture du modèle), couleur des protections, accent, silhouette (largeur, hauteur, épaules).
 const OUTFITS = [
  { suit:0x77805a, armor:0x4b5240, accent:0xd8b24a }, // olive
  { suit:0xb89f6e, armor:0x7d6a4a, accent:0xc9503a }, // désert
  { suit:0x73858f, armor:0x2f3f48, accent:0x5ad0e8 }, // acier
  { suit:0x55644a, armor:0x2d3a2c, accent:0xe0e4d8 }, // forêt
  { suit:0x70767b, armor:0x20262b, accent:0xff8a3d }, // urbain
  { suit:0xc9ccc6, armor:0x8b8f8a, accent:0x3a8dde }, // neige
  { suit:0x3a4046, armor:0x15191c, accent:0xb8ff38 }, // nuit
  { suit:0xc4aa84, armor:0x5c4a3a, accent:0xf2d46b }  // sable
 ];
 // Texture du corps en niveaux de gris : la couleur de tenue s'applique alors vraiment (au lieu de se mélanger à l'orange d'origine).
 function grayTexture(tex) {
  try {
   const img = tex.image, w = img.width, h = img.height; if (!w || !h) return null;
   const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently:true });
   x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, w, h), px = d.data;
   for (let i = 0; i < px.length; i += 4) { const l = Math.min(255, (px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11) * 1.7); px[i] = px[i + 1] = px[i + 2] = l; }
   x.putImageData(d, 0, 0);
   const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 1; t.needsUpdate = true; return t;
  } catch (_) { return null; }
 }
 const FEMALE = new Set(['medic', 'mender', 'medusa', 'nova', 'kestrel', 'glitch', 'oracle', 'wraith']);
 const BUILDS = [ // largeur, hauteur, épaules, jambes
  [1.00, 1.00, 1.00], [1.06, 1.02, 1.08], [.95, 1.04, .94], [1.10, .98, 1.12], [.97, 1.06, .98], [1.03, .96, 1.04]
 ];
 const profileOf = (agentId, fallback) => { const i = AGENT_IDS.indexOf(String(agentId || '')); return i >= 0 ? i : (fallback | 0); };

 // ---------- Matériaux et géométries mutualisés (jamais recréés par personnage) ----------
 const matCache = new Map();
 const stdMat = (color, metal, rough, emissive, ei) => {
  const k = [color, metal, rough, emissive || 0, ei || 0].join('/');
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, metalness:metal, roughness:rough, emissive:emissive || 0x000000, emissiveIntensity:ei || 0 }); matCache.set(k, m); }
  return m;
 };
 const geo = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  half: new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * .62),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12, 1, false),
  torus: new THREE.TorusGeometry(1, .16, 8, 22),
  capsule: new THREE.CapsuleGeometry(1, 1, 4, 10),
  box: new THREE.BoxGeometry(1, 1, 1)
 };
 const tintCache = new Map(), grayCache = new Map();
 // Une copie de matériau par teinte (et non par personnage).
 function tintedMaterial(base, tint) {
  const k = base.uuid + '/' + tint;
  let m = tintCache.get(k);
  if (!m) {
   m = base.clone();
   const gt = base.map && base.map.image && !/visor/i.test(base.name || '') ? (grayCache.get(base.map.uuid) || grayTexture(base.map)) : null;
   if (gt) { grayCache.set(base.map.uuid, gt); m.map = gt; m.color.set(tint); m.roughness = Math.max(.72, m.roughness); m.metalness = Math.min(.12, m.metalness); }
   else m.color.multiply(new THREE.Color(tint));
   tintCache.set(k, m);
  }
  return m;
 }

 const norm = n => String(n).replace(/[^A-Za-z0-9]/g, '').toLowerCase();
 const V3 = (x, y, z) => new THREE.Vector3(x, y, z), Y_AXIS = V3(0, 1, 0), ID_Q = new THREE.Quaternion();
 function bonesOf(root) { const m = {}; root.traverse(o => { if (o.isBone) m[norm(o.name).replace('mixamorig', '')] = o; }); return m; }


 // Textures d'arme générées une fois : acier brossé (stries + éraflures) ou polymère grenu.
 const gunTex = {};
 function gunTexture(metal) {
  const k = metal ? 'm' : 'p'; if (gunTex[k]) return gunTex[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 128, 128);
  let seed = metal ? 7 : 19; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (metal) { for (let i = 0; i < 260; i++) { const y = rnd() * 128, l = 20 + rnd() * 100, v = 120 + rnd() * 110 | 0; x.fillStyle = `rgba(${v},${v},${v},${.12 + rnd() * .22})`; x.fillRect(rnd() * 128, y, l, 1); } for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(235,235,235,${.25 + rnd() * .3})`; x.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 5, 1); } }
  else { for (let i = 0; i < 1400; i++) { const v = 100 + rnd() * 120 | 0; x.fillStyle = `rgba(${v},${v},${v},.35)`; x.fillRect(rnd() * 128, rnd() * 128, 1, 1); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 1; return (gunTex[k] = t);
 }
 const gunMat = (color, metal) => { const k = 'gun' + color + metal; let m = matCache.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color, map: gunTexture(metal), metalness: metal ? .3 : .1, roughness: metal ? .5 : .75 }); matCache.set(k, m); } return m; };
 // ---------- Équipement épousant le corps, monté sur les os (suit l'animation) ----------
 function dress(root, model, outfitIdx, build, female) {
  root.updateMatrixWorld(true);
  const B = bonesOf(root), parts = [];
  const wpos = b => b.getWorldPosition(new THREE.Vector3());
  // Repère du personnage au repos : gauche, haut, avant.
  const L = wpos(B.leftarm).sub(wpos(B.rightarm)).setY(0).normalize(), U = V3(0, 1, 0), F = L.clone().cross(U).normalize();
  const basisQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, U, F));
  const o = OUTFITS[outfitIdx % OUTFITS.length];
  const armor = stdMat(o.armor, .25, .62), trim = stdMat(o.accent, .2, .55, o.accent, .35), strap = stdMat(0x1b1d1c, .1, .85), cloth = stdMat(o.armor, .0, .92);
  const at = (l, u, f) => L.clone().multiplyScalar(l).addScaledVector(U, u).addScaledVector(F, f);
  function mount(bone, geometry, material, off, scale, quat) {
   if (!bone || model.meshy) return null;                       // le modèle Meshy porte déjà son équipement (texture)
   const mesh = new THREE.Mesh(geometry, material);
   const bq = bone.getWorldQuaternion(new THREE.Quaternion()), inv = bq.clone().invert(), ws = bone.getWorldScale(V3(1, 1, 1)).x || 1;
   mesh.position.copy(off).applyQuaternion(inv).divideScalar(ws);
   mesh.quaternion.copy(inv).multiply(quat || basisQ);
   mesh.scale.set(scale[0], scale[1], scale[2]).divideScalar(ws);
   mesh.frustumCulled = true; mesh.matrixAutoUpdate = true;
   bone.add(mesh); parts.push(mesh); return mesh;
  }
  // Segment arrondi le long d'un membre, de la fraction t0 à t1 entre l'os et son enfant.
  function sleeve(bone, child, t0, t1, r0, r1, material) {
   if (!bone || !child) return;
   const a = wpos(bone), b = wpos(child), dir = b.clone().sub(a), len = dir.length(); if (len < .01) return; dir.normalize();
   const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir);
   const c = a.clone().addScaledVector(dir, len * (t0 + t1) / 2).sub(a);
   mount(bone, taperGeo(r0, r1), material, c, [1, len * (t1 - t0), 1], q);
  }
  const taperCache = new Map();
  function taperGeo(r0, r1) { const k = r0.toFixed(2) + '/' + r1.toFixed(2); let g = taperCache.get(k); if (!g) { g = new THREE.CylinderGeometry(r1, r0, 1, 12, 1, false); taperCache.set(k, g); } return g; }
  const sw = build[2];

  // Plastron et dos : ellipsoïdes aplatis qui épousent la cage thoracique.
  mount(B.spine2, geo.sphere, armor, at(0, 1.2, 2.5), [5.4 * build[0], 6.4, 3.0]);
  mount(B.spine2, geo.sphere, armor, at(0, 1.0, -2.7), [5.0 * build[0], 6.0, 2.6]);
  mount(B.spine2, geo.sphere, trim, at(0, 3.2, 4.9), [1.6, .5, .35]);            // insigne
  // Abdomen et ceinture : tore autour de la taille + poches arrondies.
  const belt = mount(B.spine, geo.torus, strap, at(0, -1.5, 0), [4.9 * build[0], 4.9 * build[0], 3.6], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, F.clone().negate(), U)));
  for (const sd of [-1, 1]) mount(B.spine, geo.sphere, cloth, at(sd * 5.2 * build[0], -2.2, 1.0), [1.9, 2.1, 1.6]);
  // Épaulières bombées + manches renforcées + gardes d'avant-bras arrondies.
  for (const [sd, arm, fore, hand] of [[1, B.leftarm, B.leftforearm, B.lefthand], [-1, B.rightarm, B.rightforearm, B.righthand]]) {
   mount(arm, geo.half, armor, at(sd * .6, 1.5, 0), [3.7 * sw, 2.6, 3.5 * sw], basisQ);
   sleeve(arm, fore, .12, .95, 1.75, 1.45, cloth);
   sleeve(fore, hand, .08, .8, 1.5, 1.2, armor);
   if (fore) mount(fore, geo.sphere, strap, at(0, 0, 0), [1.55, 1.55, 1.55]);   // coude
  }
  // Cuisses, genoux et tibias : renforts arrondis.
  for (const [up, leg, foot] of [[B.leftupleg, B.leftleg, B.leftfoot], [B.rightupleg, B.rightleg, B.rightfoot]]) {
   sleeve(up, leg, .05, .9, 2.8, 2.2, cloth);
   if (leg) { mount(leg, geo.sphere, armor, at(0, .3, 1.7), [2.3, 2.7, 1.5]); sleeve(leg, foot, .2, .88, 2.1, 1.7, armor); }
  }
  // Poche de cuisse (côté gauche) et holster (côté droit).
  if (B.leftupleg && B.leftleg) { const a = wpos(B.leftupleg), b = wpos(B.leftleg); mount(B.leftupleg, geo.sphere, strap, a.clone().lerp(b, .38).sub(a).add(at(2.6, 0, .6)), [1.5, 2.8, 1.8]); }
  if (B.rightupleg && B.rightleg) { const a = wpos(B.rightupleg), b = wpos(B.rightleg); mount(B.rightupleg, geo.capsule, strap, a.clone().lerp(b, .35).sub(a).add(at(-2.7, 0, .5)), [1.1, 1.2, 1.0]); }
  // Cou/gorgerin et sac à dos arrondi propre à chaque silhouette.
  mount(B.neck, geo.cyl, cloth, at(0, .8, .1), [1.9, 2.0, 1.9]);
  const pack = outfitIdx % 3;
  if (pack === 0) mount(B.spine2, geo.sphere, cloth, at(0, 0.2, -5.9), [4.2, 5.2, 2.3]);
  else if (pack === 1) { mount(B.spine2, geo.capsule, cloth, at(0, 5.2, -5.4), [1.7, 1.7, 1.7], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, L))); mount(B.spine2, geo.sphere, cloth, at(0, 0, -5.6), [3.6, 4.4, 2.0]); }
  else { mount(B.spine2, geo.sphere, armor, at(-2.6, 0.5, -5.4), [2.2, 4.0, 2.0]); mount(B.spine2, geo.sphere, armor, at(2.6, 0.5, -5.4), [2.2, 4.0, 2.0]); }
  // Casque : coque supplémentaire arrondie (mentonnière + antenne radio) selon le profil.
  if (outfitIdx % 2) mount(B.head, geo.capsule, strap, at(-3.3 * 1, .6, 0), [.35, .35, 1.6], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, L)));
  // Kit tactique inspiré des références (Warzone x Valorant) : casque-micro, visière lumineuse, trois chargeurs au plastron, bandes de bras, queue de cheval.
  const glow = stdMat(o.accent, .1, .4, o.accent, 1.6), qHead = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, L));
  if (B.head) {
   mount(B.head, geo.sphere, glow, at(0, 4.6, 5.0), [2.4, .42, .6]);                                 // visière lumineuse
   for (const sd of [-1, 1]) mount(B.head, geo.cyl, strap, at(sd * 4.6, 4.2, .2), [1.6, .9, 1.6], new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.PI / 2).premultiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, L)))); // écouteurs
   mount(B.head, geo.capsule, strap, at(4.2, 3.2, 2.6), [.22, 1.5, .22], new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), 1.0).premultiply(qHead)); // perche du micro
   mount(B.head, geo.sphere, glow, at(2.4, 2.2, 4.6), [.34, .34, .34]);                             // capsule micro
   if (female) { const hair = stdMat(0x3a2418, 0, .85); mount(B.head, geo.capsule, hair, at(0, 2.2, -6.2), [1.6, 4.8, 1.5], new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -.22).premultiply(qHead)); mount(B.head, geo.sphere, strap, at(0, 5.6, -5.4), [.9, .7, .9]); }
  }
  for (const x of [-2.3, 0, 2.3]) mount(B.spine2, geo.capsule, cloth, at(x, -3.2, 5.0), [.95, 1.7, .9]);   // chargeurs
  // Armes détaillées d'après les références Meshy (carabine type M4/416 : rail quad, poignée avant, viseur holographique, crosse rétractable,
  // chargeur courbe). Une variante par famille d'arme, à l'échelle réelle (≈ 29 unités par mètre).
  const gun = new THREE.Group(), kinds = {};
  const PM = gunMat(0x4a4f54, false), MM = gunMat(0x8a949c, true), KM = gunMat(0x24272a, false), WM = gunMat(0x7a5233, false), GM = gunMat(0x56655e, false);
  const lens = stdMat(0x0d1a1f, .1, .15, 0x2fb8e8, .55), dot = stdMat(0xff2a1a, 0, 1, 0xff2a1a, 2.6);
  function buildGun(kind) {
   const g = new THREE.Group(); g.visible = false;
   const bx = (m, p, sc, rx) => { const o = new THREE.Mesh(geo.box, m); o.position.set(p[0], p[1], p[2]); o.scale.set(sc[0], sc[1], sc[2]); if (rx) o.rotation.x = rx; g.add(o); return o; };
   const cy = (m, p, r, len) => { const o = new THREE.Mesh(geo.cyl, m); o.position.set(p[0], p[1], p[2]); o.scale.set(r, len, r); o.rotation.x = Math.PI / 2; g.add(o); return o; };
   const vents = (z0, z1, y, w, n, m) => { for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * (i + .5) / n; for (const sx of [-1, 1]) bx(m, [sx * (w / 2 + .01), y, z], [.06, .5, (z1 - z0) / n * .6]); } };
   const hand = {};
   if (kind === 'rifle' || kind === 'smg') {
    const smg = kind === 'smg', zM = smg ? 10.5 : 16.4, hgEnd = smg ? 4.6 : 4.2, rear = smg ? -9.5 : -13;
    bx(PM, [0, -.55, (hgEnd - 4.1) / 2], [2.0, 1.9, hgEnd + 4.1]);                       // carter supérieur
    bx(MM, [0, .45, (hgEnd - 4.1) / 2], [1.0, .32, hgEnd + 4.1]);                       // rail supérieur
    bx(PM, [0, -2.65, -.3], [1.9, 2.1, 6.8]);                                            // carter inférieur
    bx(KM, [-0, -1.05, 4.0], [2.1, 1.3, 1.6]);                                           // puits de chargeur
    // garde-main quad rail + rails + fentes
    const hgLen = zM - 2.5 - hgEnd; bx(KM, [0, -.46, hgEnd + hgLen / 2], [2.1, 2.1, hgLen]); bx(MM, [0, .65, hgEnd + hgLen / 2], [1.0, .3, hgLen]);
    bx(MM, [0, -1.65, hgEnd + hgLen / 2], [.9, .28, hgLen]); vents(hgEnd + .6, zM - 3, -.4, 2.1, smg ? 4 : 6, PM);
    cy(MM, [0, -.1, zM - 1.2], .42, 2.4); cy(KM, [0, -.1, zM - .5], .62, 1.6);          // canon + frein de bouche
    for (const zz of [zM - .2, zM - .6, zM - 1.0]) cy(MM, [0, -.1, zz], .66, .16);
    bx(KM, [0, .95, zM - 3.6], [.22, 1.2, .35]);                                          // guidon rabattable
    bx(KM, [0, .75, 1.2], [.7, 1.0, .9]);                                                 // cran de mire arrière
    // viseur holographique : coque, fenêtre, point rouge
    bx(KM, [0, 1.9, 2.4], [1.7, 2.3, 3.9]); bx(lens, [0, 2.1, 3.0], [1.3, 1.6, .12]); const d = new THREE.Mesh(geo.sphere, dot); d.position.set(0, 2.1, 3.1); d.scale.set(.1, .1, .05); g.add(d);
    bx(PM, [0, 3.1, 2.2], [1.5, .35, 3.4]);
    // chargeur courbe + poignée pistolet + pontet + détente
    if (smg) bx(PM, [0, -6.6, 1.6], [1.5, 7.2, 2.0], -.08); else bx(PM, [0, -6.7, 3.0], [1.55, 6.8, 2.3], -.2);
    bx(MM, [0, -5.9, 3.5], [.06, 4.2, .5], -.2).position.x = .8;
    bx(PM, [0, -5.2, -2.7], [1.6, 4.9, 2.1], .42);
    bx(KM, [0, -3.55, .15], [.35, .25, 3.0]); bx(KM, [0, -4.1, 1.4], [.35, 1.4, .25]); bx(MM, [0, -3.6, -.4], [.2, 1.1, .3], .2);
    // tube de culasse + crosse rétractable avec appui-joue et plaque
    cy(KM, [0, -.3, -5.1], .72, 3.2);
    if (smg) { bx(KM, [0, -.7, rear / 2 - 2.2], [.5, .5, 5.2]); bx(PM, [0, -1.6, rear + .3], [1.2, 4.2, .7]); }
    else { bx(PM, [0, -.45, -9.3], [1.8, 1.7, 7.6]); bx(PM, [0, -2.9, rear + .45], [1.8, 5.9, 1.0]); bx(PM, [0, -2.2, -10.4], [1.2, .9, 6.2], .34); }
    // poignée verticale
    if (!smg) { bx(PM, [0, -4.2, 8.8], [1.5, 4.6, 1.5], .05); bx(MM, [0, -1.9, 8.8], [1.2, .5, 2.2]); }
    hand.R = [0, -5.5, -5.9]; hand.L = smg ? [0, -2.9, 8.2] : [0, -4.4, 6.9]; kinds[kind] = { g, rear, muzzleZ: zM + .3, muzzleY: -.1 };
   } else if (kind === 'sniper') {
    const zM = 24, rear = -14;
    bx(PM, [0, -.6, 0], [2.0, 2.0, 11]); bx(MM, [0, .5, -1], [1.0, .3, 11]);
    bx(KM, [0, -.55, 11], [1.6, 1.6, 10]); cy(MM, [0, -.1, zM - 6], .5, 12); cy(KM, [0, -.1, zM - .4], .7, 2.0);
    // lunette
    cy(KM, [0, 3.2, 1.5], 1.05, 9); cy(lens, [0, 3.2, 6.1], .95, .2); cy(lens, [0, 3.2, -3.1], .85, .2); cy(KM, [0, 3.2, 5.2], 1.45, 1.8); cy(KM, [0, 3.2, -2.2], 1.3, 1.5);
    bx(KM, [0, 1.9, 3.5], [.5, 1.6, .7]); bx(KM, [0, 1.9, -.5], [.5, 1.6, .7]);
    bx(PM, [0, -3.1, -1], [1.8, 2.0, 3.8]); bx(PM, [0, -4.9, 3.3], [1.5, 3.2, 2.1], -.12);                // boîtier + chargeur court
    bx(PM, [0, -5.0, -2.7], [1.6, 4.9, 2.1], .42);
    bx(GM, [0, -.8, -9.3], [1.9, 2.5, 7.8]); bx(GM, [0, -2.1, -13.4], [1.9, 5.4, 1.1]); bx(KM, [0, -1.9, -9.5], [1.95, .6, 5.5]);
    bx(MM, [0, 1.5, -3.5], [.4, .5, 1.2]);                                                                // culasse
    hand.R = [0, -5.2, -5.9]; hand.L = [0, -2.4, 10.2]; kinds[kind] = { g, rear, muzzleZ: zM + 1, muzzleY: -.1 };
   } else if (kind === 'shotgun') {
    const zM = 17, rear = -13;
    bx(PM, [0, -.5, -1.0], [2.1, 2.4, 8.5]); cy(MM, [0, .45, 8.5], .62, 17); cy(MM, [0, -.9, 6.8], .55, 11); cy(KM, [0, .45, zM - .1], .75, .5);
    bx(KM, [0, -1.5, 8.8], [1.4, .8, .8]);
    bx(WM, [0, -1.0, 8.0], [1.7, 1.7, 6.2]);                                                              // pompe
    bx(KM, [0, -3.1, -1.4], [1.7, 1.5, 3.2]); bx(PM, [0, -4.6, -3.7], [1.6, 4.4, 2.0], .4); bx(KM, [0, -3.5, -.1], [.3, 1.2, .3]);
    bx(WM, [0, -1.1, -8.8], [1.9, 3.1, 8.6]); bx(KM, [0, -2.6, -13], [1.95, 5.4, 1.0]);
    bx(KM, [0, 1.0, zM - 1.2], [.2, .8, .3]);
    hand.R = [0, -5.3, -5.0]; hand.L = [0, -2.5, 6.6]; kinds[kind] = { g, rear, muzzleZ: zM + .5, muzzleY: .45 };
   } else {                                                                                                    // pistolet
    bx(KM, [0, .6, 1.5], [1.7, 2.0, 9.4]); bx(MM, [0, 1.0, 5.5], [.9, 1.1, 1.4]); cy(MM, [0, .5, 6.6], .38, 1.2);
    bx(PM, [0, -1.0, 0.2], [1.5, 1.0, 5.0]); bx(PM, [0, -3.4, -1.6], [1.5, 5.2, 2.5], .22); bx(KM, [0, -1.3, 1.6], [.3, 1.0, .3]);
    bx(KM, [0, 1.6, 5.5], [.2, .5, .3]); bx(KM, [0, 1.6, -2.4], [.7, .6, .7]);
    hand.R = [0, -3.9, -3.4]; hand.L = [.2, -3.5, -2.8]; kinds[kind] = { g, rear: -4, muzzleZ: 7.4, muzzleY: .5 };
   }
   const k = kinds[kind];
   k.gripR = new THREE.Object3D(); k.gripR.position.set(...hand.R); g.add(k.gripR);
   k.gripL = new THREE.Object3D(); k.gripL.position.set(...hand.L); g.add(k.gripL);
   k.muzzle = new THREE.Mesh(geo.sphere, stdMat(0xffd27a, 0, 1, 0xffb347, 3)); k.muzzle.position.set(0, k.muzzleY, k.muzzleZ + 1.2); k.muzzle.scale.set(1.2, 1.2, 2.2); k.muzzle.visible = false; g.add(k.muzzle);
   gun.add(g);
  }
  buildGun('rifle'); kinds.rifle.g.visible = true;   // les autres familles d'armes sont construites à la demande (économie mémoire/CPU sur mobile)
  gun.scale.setScalar(1);
  const fingers = [];
  for (const sd of ['left', 'right']) for (const [fn, w] of [['thumb', .55], ['index', 1], ['middle', 1], ['ring', 1], ['pinky', 1]]) for (let i = 1; i <= 3; i++) { const b = B[sd + 'hand' + fn + i]; if (b) fingers.push({ bone: b, rest: b.quaternion.clone(), side: sd, w, i, thumb: fn === 'thumb' }); }
  const restQ = B.spine2 ? B.spine2.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
  return { B, L, U, F, parts, gun, kinds, buildGun, basisQ, restQ, fingers };
 }

 // ---------- Bras en position de tir (cinématique inverse à deux segments) ----------
 const _a = V3(0, 0, 0), _b = V3(0, 0, 0), _c = V3(0, 0, 0), _d = V3(0, 0, 0), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
 function aimBone(bone, child, target, restDirLocal) {
  // Oriente `bone` pour que sa direction (os → enfant) pointe vers `target` ; ne touche que la rotation de l'os.
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_a); const cur = child.getWorldPosition(_b).sub(_a).normalize(), want = _c.copy(target).sub(_a).normalize();
  _q1.setFromUnitVectors(cur, want);
  const bq = bone.getWorldQuaternion(_q2), nq = _q1.clone().multiply(bq);
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.copy(pq.multiply(nq)); bone.updateMatrixWorld(true);
 }
 function solveArm(arm, fore, hand, target, hint) {
  const sh = arm.getWorldPosition(V3(0, 0, 0)), el0 = fore.getWorldPosition(V3(0, 0, 0)), wr0 = hand.getWorldPosition(V3(0, 0, 0));
  const l1 = sh.distanceTo(el0), l2 = el0.distanceTo(wr0), d = Math.min(l1 + l2 - .01, Math.max(Math.abs(l1 - l2) + .01, sh.distanceTo(target)));
  const dir = target.clone().sub(sh).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const side = hint.clone().sub(dir.clone().multiplyScalar(hint.dot(dir))).normalize();
  const elbow = sh.clone().addScaledVector(dir, a).addScaledVector(side, h);
  aimBone(arm, fore, elbow);
  aimBone(fore, hand, sh.clone().addScaledVector(dir, d));
 }

 // ---------- Chargement du modèle ----------

 // ---------- Modèle Meshy : maillage texturé non riggé -> rig du soldat (os Mixamo) + poids de peau par distance aux segments d'os ----------
 const meshyCache = new Map();
 function meshyTint(base, tint) { const k = base.uuid + '/' + tint; let m = meshyCache.get(k); if (!m) { m = base.clone(); m.color.set(0xffffff).lerp(new THREE.Color(tint), .28); meshyCache.set(k, m); } return m; }
 function buildMeshyModel(vg, mg, sole, height) {
  const root = SkeletonUtils.clone(vg.scene), drop = [];
  root.traverse(o => { if (o.isSkinnedMesh || o.isMesh) drop.push(o); }); drop.forEach(o => o.parent && o.parent.remove(o));
  root.updateMatrixWorld(true);
  const B = bonesOf(root), wp = b => b.getWorldPosition(V3(0, 0, 0));
  for (const sd of ['left', 'right']) for (const k of ['forearm', 'hand']) if (B[sd + k]) B[sd + k].position.multiplyScalar(1.28);   // bras Meshy plus longs que ceux du squelette Mixamo
  for (const k of Object.keys(B)) if (/^(left|right)hand(thumb|index|middle|ring|pinky)\d$/.test(k)) B[k].position.multiplyScalar(1.3);
  root.updateMatrixWorld(true);
  // bras le long du corps (le maillage Meshy est en pose debout, bras baissés ; le squelette Mixamo est en T)
  for (const sd of ['left', 'right']) {
   const a = B[sd + 'arm'], f = B[sd + 'forearm']; if (!a || !f) continue;
   root.updateMatrixWorld(true);
   const cur = wp(f).sub(wp(a)).normalize(), dir = V3(sd === 'left' ? -.36 : .36, -1, 0).normalize();
   const dq = new THREE.Quaternion().setFromUnitVectors(cur, dir), pq = a.parent.getWorldQuaternion(new THREE.Quaternion()), wq = a.getWorldQuaternion(new THREE.Quaternion());
   a.quaternion.copy(pq.clone().invert().multiply(dq).multiply(wq));
  }
  root.updateMatrixWorld(true);
  let mesh; mg.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  const geom = mesh.geometry.clone(); geom.computeBoundingBox();
  const bb = geom.boundingBox, f = 1.09 * height / (bb.max.y - bb.min.y);
  geom.translate(-(bb.max.x + bb.min.x) / 2, -bb.min.y, -(bb.max.z + bb.min.z) / 2); geom.rotateY(Math.PI); geom.scale(f, f, f); geom.translate(0, sole, 0);
  const SEG = [['hips', 'spine'], ['spine', 'spine1'], ['spine1', 'spine2'], ['spine2', 'neck'], ['neck', 'head'], ['head', 'headtopend']];
  for (const sd of ['left', 'right']) SEG.push([sd + 'shoulder', sd + 'arm'], [sd + 'arm', sd + 'forearm'], [sd + 'forearm', sd + 'hand'], [sd + 'hand', sd + 'handmiddle1'], [sd + 'upleg', sd + 'leg'], [sd + 'leg', sd + 'foot'], [sd + 'foot', sd + 'toebase'], [sd + 'toebase', sd + 'toeend']);
  for (const sd of ['left', 'right']) for (const fn of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (let i = 1; i <= 3; i++) SEG.push([sd + 'hand' + fn + i, sd + 'hand' + fn + (i + 1)]);
  const bones = []; root.traverse(o => { if (o.isBone) bones.push(o); });
  const segs = SEG.filter(([a]) => B[a]).map(([a, b]) => {
   const p0 = wp(B[a]); let p1 = b && B[b] ? wp(B[b]) : null;
   if (!p1) { const fa = /^(left|right)hand$/.test(a) ? B[a.replace('hand', 'forearm')] : B[a].parent; p1 = p0.clone().add(p0.clone().sub(wp(fa)).multiplyScalar(/^(left|right)hand$/.test(a) ? .5 : .8)); }
   return { idx: bones.indexOf(B[a]), a: p0, ab: p1.clone().sub(p0), l2: Math.max(1e-6, p1.distanceToSquared(p0)), cap: 9 };
  });
  const pos = geom.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = V3(0, 0, 0), q = V3(0, 0, 0);
  for (let i = 0; i < n; i++) {
   v.fromBufferAttribute(pos, i);
   const ds = segs.map(sg => { const t = Math.max(0, Math.min(1, q.copy(v).sub(sg.a).dot(sg.ab) / sg.l2)); return { idx: sg.idx, cap: 9, d: q.copy(sg.ab).multiplyScalar(t).add(sg.a).distanceTo(v) }; }).filter(o => o.d <= o.cap).sort((x, y) => x.d - y.d).slice(0, 4);
   if (!ds.length) ds.push(...segs.map(sg => ({ idx: sg.idx, d: 9 })).slice(0, 1));
   let sum = 0; const w = ds.map(o => { const x = 1 / Math.pow(o.d + .012, 4); sum += x; return x; });
   for (let k = 0; k < 4; k++) { si[i * 4 + k] = ds[k] ? ds[k].idx : 0; sw[i * 4 + k] = ds[k] ? w[k] / sum : 0; }
  }
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const mat = mesh.material.clone(); mat.side = THREE.FrontSide; mat.roughness = Math.max(.6, mat.roughness); mat.metalness = Math.min(.35, mat.metalness);
  const sm = new THREE.SkinnedMesh(geom, mat); sm.frustumCulled = false;
  const skel = new THREE.Skeleton(bones);
  root.add(sm); sm.bind(skel, new THREE.Matrix4());
  const clips = (vg.animations || []).map(c => { const k = c.clone(); k.tracks = k.tracks.filter(t => !/(shoulder|arm|hand)/i.test(t.name.split('.')[0])); return k; });
  return { root, clips, meshy: true };
 }

 async function boot() {
  const loader = new GLTFLoader();
  const g = await loader.loadAsync(MODEL_URL);
  // Hauteur mesurée sur le squelette (la boîte englobante d'un maillage skinné n'est pas fiable) : sommet du crâne -> plante du pied.
  g.scene.updateMatrixWorld(true);
  const bn = bonesOf(g.scene), wy = n => bn[n] ? bn[n].getWorldPosition(new THREE.Vector3()).y : null;
  const top = wy('headtopend') ?? wy('head'), toe = Math.min(wy('lefttoeend') ?? 0, wy('righttoeend') ?? 0, wy('leftfoot') ?? 0, wy('rightfoot') ?? 0);
  const sole = toe - .035 * (top - toe) / 1.75, height = Math.max(.1, top - sole + .06 * (top - toe) / 1.75);
  s.models = [{ root: g.scene, clips: g.animations || [], minY: sole, scale: 55 / height, sy: height }];
  try {                                                                  // modèle Meshy (réaliste) si disponible ; sinon on garde le soldat de base
   const mg = await loader.loadAsync(MESHY_URL), mm = buildMeshyModel(g, mg, sole, top - sole + .02);
   s.models.unshift({ root: mm.root, clips: mm.clips, minY: sole, scale: 55 / height, sy: height, meshy: true });
   console.info('[RIVERS] soldat Meshy rigué');
  } catch (err) { console.warn('[RIVERS] modèle Meshy indisponible, soldat de base utilisé', err); }
  s.ready = true;
  console.info('[RIVERS] soldat 3D chargé :', (g.animations || []).map(a => a.name).join(', '));
 }

 const clip = (clips, words) => clips.find(c => words.some(w => c.name.toLowerCase().includes(w))) || null;
 const weaponKind = id => { id = String(id || ''); return /sniper/.test(id) ? 'sniper' : /shotgun/.test(id) ? 'shotgun' : /smg|vector|mp5/.test(id) ? 'smg' : /pistol|m9/.test(id) ? 'pistol' : 'rifle'; };
 const GUN_SCALE = { pistol: 1, smg: 1, rifle: 1, shotgun: 1, sniper: 1 };

 // Construit un personnage complet (réutilisé par les parties, le lobby et la sélection d'opérateur).
 function buildActor(agentId, seedIdx) {
  const m = s.models[0], prof = profileOf(agentId, seedIdx), outfit = prof % OUTFITS.length, build = BUILDS[(prof * 7 + 3) % BUILDS.length];
  const holder = new THREE.Group();
  const root = SkeletonUtils.clone(m.root);
  root.scale.setScalar(m.scale);
  const tint = OUTFITS[outfit].suit;
  root.traverse(n => { if (n.isMesh && m.meshy) { n.frustumCulled = false; n.material = meshyTint(n.material, tint); } else if (n.isMesh) { n.frustumCulled = false; if (n.material) n.material = Array.isArray(n.material) ? n.material.map(x => tintedMaterial(x, tint)) : tintedMaterial(n.material, tint); } });
  const gear = dress(root, m, outfit, build, FEMALE.has(agentId));
  holder.add(gear.gun);                                                   // l'arme vit dans le repère du personnage, positionnée par poseArms
  // Silhouette propre : largeur, hauteur, épaules.
  root.scale.set(m.scale * build[0], m.scale * build[1], m.scale * build[0]);
  holder.add(root);
  const mixer = new THREE.AnimationMixer(root), actions = {};
  for (const [k, words] of Object.entries({ idle:['idle','stand'], walk:['walk'], run:['run'] })) { const c = clip(m.clips, words); if (c) actions[k] = mixer.clipAction(c); }
  const first = actions.idle || actions.walk || actions.run; if (first) first.play();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(10, 14), stdMat(0x080c0e, 0, 1)); shadow.material = shadow.material.clone(); shadow.material.transparent = true; shadow.material.opacity = .28; shadow.material.depthWrite = false;
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .12; holder.add(shadow);
  return { holder, root, mixer, actions, current: first, model: m, gear, kind: 'rifle', speed: 0, x: 0, z: 0, fireK: 0, deadT: 0, acc: 0, build, outfit, sh: shadow };
 }
 s.buildActor = buildActor; s.poseArms = poseArms; s.applyPose = (a, e, dt) => applyPose(a, e, dt);

 // Pose de l'arme + bras, appliquée après l'animation de jambes/torse.
 const _gp = V3(0, 0, 0), _gq = new THREE.Quaternion(), _tr = V3(0, 0, 0), _tl = V3(0, 0, 0), _hint = V3(0, 0, 0), _off = V3(0, 0, 0), _m4 = new THREE.Matrix4();
 const FINGER_SIGN = { left: 1, right: -1 };
 function poseArms(a, e, t) {
  const g = a.gear, B = g.B; if (!B.spine2 || !B.rightarm || !B.leftarm) return;
  const kind = weaponKind(e && e.cur); a.kind = kind;
  const gs = GUN_SCALE[kind] || 1; g.gun.scale.setScalar(gs);
  if (!g.kinds[kind] && g.buildGun) g.buildGun(kind);
  const gk = g.kinds[kind] || g.kinds.rifle; for (const kk in g.kinds) g.kinds[kk].g.visible = g.kinds[kk] === gk;
  const pist = kind === 'pistol';
  const crouch = (e && e.stance === 'crouch') ? 1 : 0, reload = e && e.rl > 0 ? 1 : 0;
  // L'arme est tenue devant la poitrine, légèrement à droite, alignée sur la direction du torse.
  g.gun.parent.updateMatrixWorld(true);
  const spQ = B.spine2.getWorldQuaternion(new THREE.Quaternion()), spP = B.spine2.getWorldPosition(V3(0, 0, 0));
  // Repère « torse » courant (les axes monde du personnage au repos sont tournés comme l'os).
  const delta = spQ.clone().multiply(g.restQ.clone().invert());
  const fw = g.F.clone().applyQuaternion(delta), up = g.U.clone().applyQuaternion(delta), lf = g.L.clone().applyQuaternion(delta);
  const recoil = a.fireK * 1.6;
  // Position réelle : crosse dans le creux de l'épaule droite, joue contre la crosse, canon légèrement incliné vers l'axe du corps ;
  // « low ready » (canon vers le bas, crosse à l'épaule) pendant la course sans tir.
  const firing = a.fireK > .05 || (e && e.flash > 0), sprinting = a.speed > 105 && !firing && !reload;
  a.lr = (a.lr || 0) + ((sprinting ? 1 : 0) - (a.lr || 0)) * .18; const lr = a.lr;
  const gpos = spP.clone().addScaledVector(fw, (pist ? 17.5 : .2 - gk.rear) - recoil - lr * 1.5).addScaledVector(up, (pist ? 3.6 : 2.0) - lr * 3.0 - crouch * .0 - reload * 1.6).addScaledVector(lf, (pist ? -1.3 : -3.9) + lr * .6);
  const aimUp = (a.aimUp || 0) - lr * .62;
  const holder = g.gun.parent;
  g.gun.position.copy(holder.worldToLocal(gpos.clone()));
  _m4.makeBasis(lf, up, fw);           // repère direct : x = gauche du personnage, y = haut, z = avant
  _gq.setFromRotationMatrix(_m4).multiply(_q1.setFromAxisAngle(V3(0, 1, 0), (pist ? .04 : .14) + lr * .1)).multiply(_q2.setFromAxisAngle(V3(1, 0, 0), -aimUp));
  g.gun.quaternion.copy(holder.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(_gq));
  g.gun.updateMatrixWorld(true);
  gk.gripR.getWorldPosition(_tr); gk.gripL.getWorldPosition(_tl);
  if (reload) _tl.addScaledVector(up, -3.2).addScaledVector(fw, -3.5);
  const hintR = _hint.copy(lf).multiplyScalar(-.45).addScaledVector(up, -1).normalize().clone(), hintL = lf.clone().multiplyScalar(.35).addScaledVector(up, -1).normalize();   // coudes rentrés, pas d'aile de poulet
  if (kind === 'pistol') _tl.copy(_tr).addScaledVector(lf, .6).addScaledVector(fw, .2).addScaledVector(up, -.3);
  // Membre inutilisable : le bras pend le long du corps au lieu de tenir l'arme.
  const WB = window.WASTELAND_BODY, bh = e && e.bodyHealth;
  const armLost = { left: !!(bh && bh.armL <= 0), right: !!(bh && bh.armR <= 0) };
  if (armLost.left) _tl.copy(spP).addScaledVector(lf, 6.2).addScaledVector(up, -11).addScaledVector(fw, .6);
  if (armLost.right) _tr.copy(spP).addScaledVector(lf, -6.2).addScaledVector(up, -11).addScaledVector(fw, .6);
  solveArm(B.rightarm, B.rightforearm, B.righthand, _tr, hintR);
  solveArm(B.leftarm, B.leftforearm, B.lefthand, _tl, hintL);
  // Doigts refermés sur la poignée (main droite) et le garde-main (main gauche) ; pouce moins plié.
  if (g.fingers) { const ax = V3(0, 0, 1), q = _q1; for (const f of g.fingers) { if (armLost[f.side]) { f.bone.quaternion.copy(f.rest).multiply(q.setFromAxisAngle(ax, .35 * FINGER_SIGN[f.side] * f.w)); continue; } const open = (kind === 'pistol' && f.side === 'left') ? .5 : 1, ang = (f.thumb ? .5 : 1.05 + (f.i - 1) * .12) * open * (f.side === 'right' ? 1 : 1) * (FINGER_SIGN[f.side]); f.bone.quaternion.copy(f.rest).multiply(q.setFromAxisAngle(ax, ang * f.w)); } }
  gk.muzzle.visible = !!(e && e.flash > 0);
 }


 // Poses procédurales ajoutées après l'animation : accroupi, glissade, saut (appliquées juste après mixer.update).
 function applyPose(a, e, dt) {
  const B = a.gear.B, kk = Math.min(1, dt * 10 * 1);
  const crouch = e.stance === 'crouch' ? 1 : e.stance === 'prone' ? 1.25 : 0, slide = (e.slideT || 0) > 0 ? 1 : 0, jump = Math.min(1, (e.jumpZ || 0) / 25);
  a.crouch = (a.crouch || 0) + (crouch - (a.crouch || 0)) * kk; a.slide = (a.slide || 0) + (slide - (a.slide || 0)) * kk; a.jump = (a.jump || 0) + (jump - (a.jump || 0)) * Math.min(1, dt * 14);
  const c = a.crouch, sl = a.slide, j = a.jump, bend = Math.max(c, sl * 1.1) + j * .6;
  if (bend > .01) {
   if (B.hips) B.hips.position.y -= (.26 * Math.max(c, sl * 1.2)) ;
   for (const sd of ['left', 'right']) {
    const u = B[sd + 'upleg'], l = B[sd + 'leg'], f = B[sd + 'foot'];
    if (u) u.rotateX(-bend * 1.05); if (l) l.rotateX(bend * 1.7); if (f) f.rotateX(-bend * .6);
   }
   if (B.spine && c > .01) B.spine.rotateX(.28 * Math.min(1.2, c));
  }
  a.root.rotation.x = -sl * .9; a.root.position.y = -sl * 2.4;
  // Boiterie progressive : bassin qui bascule du côté de la jambe blessée, pas plus court.
  const bh = e.bodyHealth, lm = bh ? Math.max(0, Math.min(1, (90 - Math.min(bh.legL, bh.legR)) / 90)) : 0;
  if (lm > .02 && a.speed > 13 && B.hips && B.spine) {
   const ph = performance.now() * .0075 * Math.min(1.6, .6 + a.speed / 140), weakL = bh.legL < bh.legR ? 1 : -1;
   B.hips.position.y -= lm * .55 * (.5 + .5 * Math.sin(ph)) * (1 + c * .3);
   B.hips.rotateZ(weakL * lm * .09 * Math.sin(ph)); B.spine.rotateZ(-weakL * lm * .07 * Math.sin(ph));
  }
 }

 s.render = data => {
  if (!s.ready) return;
  try {
   const { ents, p, view, proj, pw, ph, dt, zOf, heightAt, inR } = data; if (!view || !proj || !pw || !ph) return;
   if (!s.renderer) initRenderer();
   if (s.w !== pw || s.h !== ph) { s.w = pw; s.h = ph; s.renderer.setSize(pw, ph, false); }
   s.camera.matrixWorldInverse.fromArray(view); s.camera.matrixWorld.copy(s.camera.matrixWorldInverse).invert();
   s.camera.projectionMatrix.fromArray(proj); s.camera.projectionMatrixInverse.copy(s.camera.projectionMatrix).invert();
   const now = performance.now() / 1000;
   s.frame = ((s.frame || 0) + 1) | 0;
   // Les personnages vivants proches sont dessinés (au plus 14, les plus proches) ; les morts tombent puis disparaissent.
   const list = [];
   for (let i = 0; i < ents.length; i++) {
    const e = ents[i]; if (!e || e === p || e.zombie || !inR(e.x, e.y) || (e.lv || 0) !== (p.lv || 0) || (e.airDrop && e.airDrop.stage === 'plane')) continue;
    const dx = e.x - p.x, dz = e.y - p.y, d2 = dx * dx + dz * dz;
    if (!e.alive && !s.actors.has(e)) continue;
    list.push({ e, i, d2 });
   }
   list.sort((x, y) => x.d2 - y.d2); if (list.length > 14) list.length = 14;
   const active = new Set(list.map(x => x.e));
   for (const [e, a] of s.actors) if (!active.has(e) || (a.deadT > 4)) { s.scene.remove(a.holder); a.mixer.stopAllAction(); s.actors.delete(e); }
   for (const { e, i, d2 } of list) {
    let a = s.actors.get(e);
    if (!a) { a = buildActor(e.agentId, i); a.x = e.x; a.z = e.y; s.scene.add(a.holder); s.actors.set(e, a); }
    const dist = Math.sqrt(d2), step = Math.hypot(e.x - a.x, e.y - a.z), v = dt > 0 ? step / dt : 0;
    a.speed += (v - a.speed) * Math.min(1, dt * 8); a.x = e.x; a.z = e.y;
    const ground = (heightAt ? heightAt(e.x, e.y) : 0) + (zOf ? zOf(e) : 0) + (e.airDrop ? (e.airDrop.altitude || 0) : 0);
    a.holder.position.set(e.x, ground - a.model.minY * a.model.scale * a.build[1], e.y);
    a.holder.rotation.y = -Math.PI / 2 - (e.a || 0);   // l'avant du modèle est -Z
    // Mort : chute en arrière, puis disparition.
    if (!e.alive) {
     a.deadT += dt; const k = Math.min(1, a.deadT / .55), ease = k * k * (3 - 2 * k);
     a.root.rotation.x = -ease * 1.45; a.root.position.y = -ease * 1.8; a.mixer.timeScale = Math.max(0, 1 - k);
     a.gear.gun.visible = a.deadT < .25; a.mixer.update(Math.min(.05, Math.max(0, dt) * (1 - k)));
     continue;
    }
    // Animation : vitesse réelle -> idle / marche / course, cadence synchronisée sur la vitesse.
    const want = a.speed > 13 ? (e.sprint || a.speed > 105 ? 'run' : 'walk') : 'idle';
    const n = a.actions[want] || a.actions.idle || a.actions.walk || a.actions.run;
    if (n && n !== a.current) { n.reset().play(); if (a.current) a.current.crossFadeTo(n, .22, false); a.current = n; }
    a.mixer.timeScale = want === 'idle' ? 1 : Math.max(.6, Math.min(1.7, a.speed / (want === 'run' ? 150 : 80)));
    // Éloigné : animation et armes moins fréquentes (économie CPU sur mobile).
    a.acc += dt; const every = dist > 1300 ? 4 : dist > 700 ? 2 : 1;
    a.fireK = Math.max(0, a.fireK - dt * 9); if (e.flash > 0) a.fireK = 1;
    a.holder.visible = true; a.gear.gun.visible = true;
    if ((s.frame + i) % every === 0) {
     a.mixer.update(Math.min(.1, a.acc)); a.acc = 0;
     // Accroupi : jambes raccourcies, buste incliné ; course : buste penché vers l'avant.
     applyPose(a, e, dt * every);
     a.holder.updateMatrixWorld(true);
     poseArms(a, e, now);
    }
   }
   s.renderer.resetState(); s.renderer.render(s.scene, s.camera);
  } catch (err) {
   console.error('[RIVERS] GLB rendu en échec, retour aux modèles intégrés', err);
   s.failed = true; s.ready = false; for (const a of s.actors.values()) s.scene.remove(a.holder); s.actors.clear();
   if (s.renderer) { s.renderer.dispose(); s.renderer = null; }
  }
 };

 function initRenderer() {
  const canvas = document.getElementById('riversHumanoidCanvas'); if (!canvas) throw Error('Canvas humanoïde absent');
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:false, depth:true, powerPreference:'low-power' }) || canvas.getContext('webgl', { alpha:true, antialias:false, depth:true, powerPreference:'low-power' });
  if (!gl) throw Error('WebGL indisponible');
  s.renderer = new THREE.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:false, powerPreference:'low-power' });
  s.renderer.setPixelRatio(1); s.renderer.setClearColor(0x000000, 0); s.renderer.autoClear = true;
  s.renderer.toneMapping = THREE.ACESFilmicToneMapping; s.renderer.toneMappingExposure = 1.05;
  s.renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (!s.scene) {
   s.scene = new THREE.Scene(); s.camera = new THREE.Camera(); s.camera.matrixAutoUpdate = false; s.camera.matrixWorldAutoUpdate = false;
   s.scene.add(new THREE.HemisphereLight(0xe4edf4, 0x27302d, 1.35));
   const sun = new THREE.DirectionalLight(0xffe6c6, 2.0); sun.position.set(-180, 260, 120); s.scene.add(sun);
  }
 }
 boot().catch(err => { console.warn('[RIVERS] GLB indisponible, modèles de secours conservés', err); s.failed = true; s.ready = false; });
})();
