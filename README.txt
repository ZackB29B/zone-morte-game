PASSE 53 · CHARGEUR DE MODÈLES GLB (IA MESHY / HIGGSFIELD)
==========================================================

Contexte : l'utilisateur a demandé d'ajouter "Higgsfield et Meshy" pour
aider à faire les personnages. Aucun de ces services ne peut être appelé
depuis le code du jeu sans compte/clé API ; en revanche, le moteur peut
maintenant CHARGER les modèles 3D (.glb) que l'utilisateur génère lui-même
sur Meshy, et les utiliser à la place du corps procédural.

Moteur (public/index.html, RIVERS) :
- Nouveau parseur GLB binaire : magic/version, chunks JSON + BIN, accès
  buffers, matrices hiérarchiques des nodes (matrix ou TRS), primitives
  TRIANGLES, indices facultatifs, couleurs `baseColorFactor`.
- Normalisation au chargement : pieds à Y=0, hauteur ramenée à 52 unités,
  centrage XZ, normales renormalisées ; limite 40 000 triangles
  (GLB_MAX_TRI) ; fichier refusé (null) si invalide ou corrompu.
- Registre MODELS avec états none/loading/ready/fail : fetch unique
  `/models/<nom>.glb`, 404 => état fail sans nouvelle requête.
- `drawGLBModel` : buffer direct au format 10 floats du moteur, rotation
  yaw (ra = 1.5708 - yaw) pour orienter le +Z du modèle vers l'avant,
  avec offset vertical (saut).
- Passe de rendu dédiée APRES le flush principal + calques alpha/emissif
  (les uniforms monde y sont valides), avec flush intermédiaire si le
  buffer déborde ; occlusion gérée par le depth test.
- Hook dans la boucle personnages : modèle demandé selon l'entité
  (bot.glb pour les bots, rem.glb, operator-<skin>.glb pour le joueur —
  visible en killcam/spectateur), distance max 1100 unités ; si le
  modèle est prêt, barre de vie dessinée inline puis `continue` (le corps
  procédural est sauté) ; sinon fallback procédural inchangé.
- Exposition tests : `ZM3D.glb = { want, status, parse }`.

Dossier public/models/ :
- LISEZMOI.txt : guide complet en français (noms de fichiers reconnus,
  prompts Meshy conseillés, réglages d'export, contraintes moteur,
  rôle de Meshy = modèles 3D vs Higgsfield = vidéos/concepts uniquement).
- Aucun .glb n'est livré : tant qu'aucun fichier n'est déposé, le jeu est
  STRICTEMENT identique visuellement (fallback procédural partout).

Tests : parseur validé sur GLB synthétique (6 sommets, pieds 0, sommet 52,
couleurs conservées, GLB tronqué -> null), rendus procédural + GLB +
killcam, projection OK, 0 canvas 2D, syntaxe des 8 blocs inline OK.

PASSE 52 · PERSONNAGES RÉALISTES : OPÉRATEURS, VISAGES ET ANIMATIONS

Note préalable : le fichier « rivers-humanoids.js » mentionné dans la demande
n'existe pas dans le dépôt (vérifié sur toutes les branches et tout l'historique),
et aucun fichier .glb n'est présent. Le moteur RIVERS est un rasterizer WebGL
maison (un seul programme, pas de loader de modèles, pas de textures, pas de
skinning) : intégrer des modèles GLB exigerait de réécrire le moteur. Conformément
à la consigne de secours, la refonte est donc 100 % procédurale.

- Système d'opérateurs dans le moteur 3D : chaque skin correspond à une identité
  complète (camouflage parmi 7, gilet assorti, teinte de peau, coiffure, barbe,
  couvre-chef, sac à dos, lunettes). Le joueur garde son opérateur ; chaque bot
  reçoit une identité déterministe (hash de son nid/pseudo) : même bot = même
  soldat toute la partie. Les ennemis « rem » gardent leur silhouette sombre.
- Visages détaillés : crâne, mâchoire, pommettes, nez complet (arête, pointe,
  ailes), lèvres haute/basse, plis naso-géniaux, oreilles, cou. Le teint varie
  par opérateur ; les cagoules reçoivent un tissu avec fente des yeux et valve
  de respiration.
- Coiffures : coup court, buzz, chignon, mohawk, crête rasée — aucune pour
  cagoule/capuche. Couvre-chefs : casque avec bourrelet arrière, casquette
  (dôme + visière + bouton), béret incliné avec insigne, capuche, cagoule.
  Barbes : complète, goatee, naissante.
- Équipement tactique : veste à plis (deux bandes sombres qui glissent avec
  l'allure), fermeture éclair de gilet, poches cargo sur les deux jambes,
  plaques de tibia avec sangle, sac à dos (1 ou 3 plaques selon l'opérateur),
  bottes renforcées et gants.
- Postures : accroupi (0.66) et ventral (0.52) compactent tout le corps, la
  barre de vie suit la taille réelle, penché en sprint, inclinaison en plein
  ventre. Saut : tout le corps monte avec jumpZ.
- Animation de rechargement : l'arme s'abaisse et s'incline, la main d'appui
  vient chercher le chargeur au puits puis remonte — visible sur tous les
  personnages (joueur en TPS, bots, killcam).
- Boutique : les nuanciers de skin passent en dégradé camouflage + gilet pour
  représenter visuellement chaque opérateur.

- Fusion avec les travaux parallèles (scorestreaks, nouvelles armes, radio, PWA)
  : les deux systèmes d'apparence ont été unifiés. Sont conservés du travail
  parallèle : le léger balancement d'attente propre à chaque soldat, la
  réaction du corps et de la tête aux tirs, le bonnet et le bandeau d'équipe
  (avec brassard coloré), la variation de teinte du casque, et les
  prévisualisations SVG des opérateurs dans la boutique (les nuanciers en
  dégradé sont retirés, remplacés par ces aperçus plus complets).
- Corrections au passage : le code fusionné référencait des variables jamais
  définies (V, swayS, idleW, seed, cd, st.fl) qui auraient fait échouer le
  rendu de tous les personnages — toutes définies/gérées maintenant.
  L'aperçu du viseur dans les réglages, revenu en canvas 2D, est de nouveau
  en SVG pur (règle « zéro canvas 2D » respectée).

Vérifié : syntaxe 0 erreur sur les 8 blocs de script, harness 3D OK (opérateurs,
visages, postures, rechargement, corps au sol, impacts, ennemis « rem » et
bots d'équipe exercés, projection écran valide), serveur testé (page 200,
tous les marqueurs présents, 0 canvas 2D).

PASSE 51 · BÂTIMENTS ENRICHERS ET IMPACTS PERSISTANTS

- Auvents en toile au-dessus des entrées (un bâtiment sur deux) : toile inclinée
  4 coloris, bordure frontale et montants métalliques.
- Escaliers de secours métalliques en façade sur les grandes empreintes :
  paliers à chaque étage, marches inclinées, garde-corps et poteaux.
- Enseignes lumineuses en façade : caisson sombre, face colorée émissive
  (4 coloris) et halo lumineux la nuit tombée.
- Impacts de balles persistants sur les murs : chaque tir qui touche un mur
  laisse une plaque sombre avec éclat clair, conservée pendant la partie
  (plafonnée aux 90 plus récents), rendue en 3D sur le mur lui-même.

Vérifié : syntaxe 0 erreur sur les 4 blocs de script, harness 3D OK (impacts
muraux exercés), serveur testé (page 200, tous les marqueurs présents).

PASSE 50 · CORPS AU SOL, RÉAPPARITIONS ET ÉCRAN DE FIN

- Corps au sol : quand un soldat est éliminé, son corps (torse, casque, jambes
  repliées, arme tombée) reste visible 4 secondes, avec une flaque de sang qui
  s'étale progressivement, puis disparaît. Les zombies laissent une flaque verte.
- Modes à réapparition (Gun Game, Élimination confirmée) : la réapparition se
  fait maintenant après les 4 secondes de corps au sol, avec un bandeau rouge
  « ÉLIMINÉ · RÉAPPARITION DANS Xs » et un compte à rebours. Dans les autres
  modes, la mort est définitive : killcam puis rapport de fin.
- Écran Victoire / Défaite rétabli pour TOUS les modes : le décompte de fin de
  partie ne dépend plus de la boucle de simulation (il survit à toute erreur),
  la cinématique de fin ne peut plus masquer le rapport, et un affichage de
  secours garantit que l'écran s'affiche quoi qu'il arrive.

Vérifié : syntaxe 0 erreur sur les 4 blocs de script, harness 3D OK (corps au
sol exercé), serveur testé (page 200, bandeau et corps présents).

PASSE 49 · OPTIMISATION DES PERFORMANCES

- Terrain 3D statique précalculé : le sol (environ 4 600 triangles) n'est plus reconstruit
  à chaque image. Il est généré une seule fois par carte puis dessiné depuis un VBO WebGL
  dédié — c'est le plus gros gain CPU par image du jeu.
- Emplacements d'attributs GL résolus une seule fois au démarrage (plus d'appels
  getAttribLocation / vertexAttribPointer répétés inutilement).
- IA des bots lointains allégée : hors ligne, les bots à plus de 1 100 unités réfléchissent
  à 30 Hz (une image sur deux) avec un temps accumulé, sans changer leur comportement.
- Distances au carré partout dans les boucles chaudes : dégâts de la zone, arrêt des
  douilles, sous-échantillonnage des balles — fini les racines carrées (hypot) par image.
- Rejet rapide des cibles hors de portée dans les collisions de balles (test au carré avant
  les tests précis de boîte orientée et de hauteur de terrain).
- Plafond de 240 douilles / chargeurs au sol pour éviter toute croissance infinie.
- Le tableau nearB (bâtiments proches) est un Uint8Array réutilisé, plus aucune allocation
  par image.

Vérifié : syntaxe 0 erreur sur les 4 blocs de script, harness 3D OK (cache de terrain
exercé), serveur testé (page 200, tous les marqueurs présents, zéro canvas 2D).

PASSE 48 · SUPPRESSION TOTALE DE L'INSERTION AÉRIENNE
- L'insertion aérienne (écran de saut, avion, cabine d'hélicoptère, descente
  en parachute et sac de largage) est entièrement retirée : le système ne
  fonctionnait plus et alourdissait le jeu. Les parties démarrent désormais
  directement au sol, sans écran intermédiaire.
- Supprimé : l'écran #dropIntro (HUD de saut, pad tactile, jauge d'altitude),
  tout son CSS, la caméra de cabine, le rendu 3D de l'hélicoptère, du
  parachutiste vu de derrière et de la voile, ainsi que tout le code mort
  (dropPhase, airDrop, dropPack, dropInput, dropFar…).
- Le ciblage, la visée et les commandes reviennent à leur comportement normal
  (plus de pénalités ni de limites de caméra liées à la chute).
- LES CAISSES DE RAVITAILLEMENT AIRDROP (largages légendaires avec parachute
  sur la carte et marqueurs minimap) SONT CONSERVÉES : seule l'insertion des
  soldats a été supprimée.
- Le briefing de démarrage ne mentionne plus l'hélicoptère d'insertion.
- Environ 530 lignes de code mort supprimées ; le rendu et la simulation sont
  allégés d'autant.
- Vérifié : syntaxe 0 erreur, harness 3D OK (6 rendus + projection), serveur
  testé (page 200, plus aucune trace de l'insertion aérienne).

PASSE 47 · FLUIDITÉ MAXIMALE (DOM ET GÉOMÉTRIE)
- Réticule SVG : reconstruit seulement quand son dessin change réellement
  (immobile = zéro manipulation du DOM), au lieu d'un innerHTML par image.
- Minimap SVG : rafraîchie à ~20 images/s au lieu de chaque image (largement
  suffisant pour une carte tactique), ce qui évite un parse/rendu DOM
  complet 60 fois par seconde.
- Étalonnage colorimétrique (filtre CSS, voile, grain) : les 3 écritures de
  style par image ne se font plus que quand l'heure ou la météo changent.
- Ciel, halo de zone et flash de dégâts : écritures de style limitées aux
  changements effectifs (arrondi au demi-pixel pour le ciel).
- Étiquettes de sites : texte écrit seulement s'il change.
- Terrain 3D et éparses : les mailles/cellules entièrement derrière la
  caméra ne sont plus construites (environ la moitié de la géométrie
  économisée) ; désactivé en insertion aérienne où la caméra haute voit le
  sol en plongée.
- Vérifié : syntaxe 0 erreur, harness 3D OK (6 rendus), serveur testé.

PASSE 46 · FLUIDITÉ ET NUAGES SUR TOUTE LA CARTE
- Ombres de nuages repensées : elles ne sont plus générées autour du joueur
  mais posées sur une grille monde fixe couvrant TOUTE la carte (placement
  déterministe, ~70 nuages), dérivent avec le vent et s'enroulent aux bords
  de la map comme dans un vrai monde 3D. Seules celles proches du joueur et
  devant la caméra sont dessinées (7 à 12 à l'écran), le reste de la carte
  garde ses nuages sans coût de rendu.
- Résolution adaptative : quand le GPU peine (frames longues en moyenne),
  la résolution interne baisse par paliers invisibles (jusqu'à -38 % de
  pixels) puis remonte dès que le framerate récupère. Très efficace sur
  téléphone, aucun réglage à toucher.
- Barils en flammes avec LOD : au-delà de 900 unités, seul le fût statique
  est dessiné (flammes, lueur et fumée réservées aux barils proches).
- Poussière en suspension allégée en qualité « basse » (10 particules au
  lieu de 24).
- Vérifié : syntaxe 0 erreur, harness 3D OK (6 rendus), couverture nuages
  simulée sur toute la carte (t = 0 et t = 10 min, plusieurs positions),
  serveur testé.

PASSE 45 · ATMOSPHÈRE DE CHAMP DE BATAILLE
- Barils rouillés en flammes disséminés sur toutes les cartes (placement
  déterministe, identique chez tous les joueurs) : fût cerclé posé sur une
  mare de suie, braises dans l'ouverture, flammes animées, lueur chaude
  additive qui pulse et colonne de fumée noire.
- Ombres de nuages dérivantes : cinq vastes taches sombres et douces glissent
  lentement au sol autour du joueur et balaient le terrain.
- Lueur de tir au sol : chaque coup part avec une flaque de lumière chaude
  projetée devant le canon, synchronisée sur le recul de l'arme.
- Phares de véhicules la nuit : cônes de lumière volumétriques et flaques
  chaudes au sol devant berlines, camions et buggys (duos de phares, faisceau
  central pour le buggy), intensité liée au cycle jour/nuit.
- Vérifié : syntaxe 0 erreur, harness 3D OK sur 6 rendus (jour, visée,
  tangage, au volant, nuit), serveur testé.

PASSE 44 · ZÉRO CANVAS 2D, TOUT EN 3D WEBGL
- Dernière trace de canvas 2D supprimée : le jeu ne repose plus que sur un
  seul moteur de rendu monde, ZM3D (WebGL). Aucun getContext('2d') dans le
  code, côté client comme côté grenades.
- L'ancien calque 2D plein écran (#c) est remplacé par une pile DOM/SVG :
  couche #hudFx (teinte ciel statique en dégradés CSS, lunette de visée en
  SVG statique reconstruite au redimensionnement, réticule dynamique en SVG,
  étiquettes de sites projetées via ZM3D.project, flash de dégâts) et
  #touchLayer pour la souris, le clavier et le tactile (joysticks virtuels
  redessinés en DOM).
- Minimap passée du canvas 2D au SVG : bâtiments, véhicules orientés, zone,
  airdrops (losange posé / double cercle en chute), allié, joueur et sa
  direction.
- Météo 2D résiduelle (pluie/neige en canvas) supprimée : la pluie et la
  neige 3D de ZM3D font déjà le travail.
- grenades.js : l'overlay canvas (fumées, sprites de grenades, flash) est
  retiré ; flashbang et voile de fumée deviennent des calques DOM pilotés
  par frame, tout l'effet monde restant rendu par ZM3D.
- Grain de film et texture de sol en canvas remplacés par un bruit SVG
  feTurbulence (données inline, aucune canvas cachée).
- Scènes d'intro : plus de repli 2D (boot-2d) ; sans WebGL, un écran
  d'erreur clair s'affiche au lieu d'un rendu dégradé.
- Correctif au passage : les véhicules ne s'affichaient pas (coordonnées
  latérales lues hors bornes dans les aides de dessin seg/wheel/poussière) ;
  berlines, camions et buggys sont maintenant visibles et correctement
  orientés, y compris au volant (surélévation de caméra vérifiée).

LOBBY v7 : en-tete compact, defis/passes sous la config (ils etaient dans l en-tete), barre JOUER toujours visible avec resume du mode, bouton Changer d appareil retire.
DETECTION AUTO PC/MOBILE : un seul bouton Jouer, mode tactile ou clavier/souris choisi automatiquement.
KILLCAM v5 : tirs/impacts, sang, secousse, gaz, ralenti final, carte du tueur, ESPACE pour passer.

ZONE MORTE + SUPABASE · PASSE 38

FICHIERS
- server.js : serveur Express/Socket.IO et connexion Supabase côté serveur
- public/index.html : jeu
- public/grenades.js : script des grenades
- online.js : fonctionnalités multijoueur
- supabase-setup.sql : schéma Supabase idempotent à exécuter dans SQL Editor
- migrate-users.js : migration sécurisée des comptes depuis data/users.json
- .env.example : exemple sans clé secrète

1) SUPABASE
- Ouvre ton projet Supabase.
- Va dans SQL Editor > New query.
- Copie le contenu de supabase-setup.sql, puis clique Run.
- Dans Project Settings > API, récupère Project URL et la clé service_role/secret.

2) RENDER
Dans ton service Render > Environment, ajoute :
SUPABASE_URL = https://pqcfhikitdddsvjtoffe.supabase.co
SUPABASE_SERVICE_ROLE_KEY = ta clé secrète service_role (ne la partage jamais).
Puis sauvegarde et redéploie.

Ne place JAMAIS la clé service_role dans index.html, dans un fichier public, ou dans GitHub.

3) TEST
Après déploiement, ouvre le jeu, crée un compte de test, puis recharge la page et reconnecte-toi.
La progression sauvegardée via /api/user/data est conservée dans Supabase.
Le cookie de session est en mémoire côté serveur : après un redémarrage/déploiement,
les joueurs devront se reconnecter, mais leurs comptes et progression restent stockés.

STOCKAGE LOCAL DE SECOURS
Sans variables Supabase, le serveur utilise encore data/users.json en local.
Sur Render, ce stockage local n'est pas garanti sans disque persistant.
Pour migrer un ancien fichier data/users.json vers Supabase, après avoir exécuté supabase-setup.sql et configuré les deux variables ci-dessus :
- npm run migrate:users -- --dry-run (vérifie le fichier sans rien envoyer)
- npm run migrate:users (importe les comptes valides par lots)
- Pour un autre emplacement : npm run migrate:users -- ./chemin/users.json
La migration ignore les comptes déjà présents dans Supabase et ne les écrase pas. Garde une copie de sauvegarde du fichier source.


PASSE 38 · MOTEUR 3D SOLO COMMUN
- Le bouton JOUER lance désormais le moteur WebGL pour tous les modes solo.
- Survie zombie : vagues d'infectés, boss, butin et cinématique d'insertion.
- Entraînement : cibles de tir, sans ennemis hostiles.
- Battle royale, escouade, duel et classé hors ligne : combattants hostiles contrôlés par l'IA,
  dégâts à distance, élimination de la menace et victoire de secteur.
- Les commandes clavier/tactiles, les armes et les skins d'opérateur restent accessibles.

PASSE 43 · CARTES AGRANDIES ET VÉHICULES PILOTABLES
- Toutes les cartes passent de 13 000 à 17 000 unités de côté (+71 % de
  surface) : plus de place pour les véhicules et de longues traversées.
- Les véhicules pilotables, jusque-là désactivés, sont réactivés : jusqu'à
  12 véhicules par partie (berlines civiles, camions militaires, buggys),
  répartis sur des emplacements dégagés, loin des bâtiments et des
  obstacles, déterministes en multijoueur (graine de salon).
- Montée/descente à la touche E (invite à l'écran), conduite Z/S/Q/D,
  caméra surélevée au-dessus du toit (écoutille), collisions bâtiments et
  obstacles, sortie automatique si le conducteur est à terre.
- Véhicules entièrement redessinés en 3D : berline (habitacle vitré à
  montants, pare-chocs chromés, optiques avant/arrière émissifs,
  rétroviseurs), camion (cabine vitrée, benne bâchée, pare-buffle,
  échappement, six roues jumelées), buggy (arceau tubulaire, siège baquet,
  moteur exposé, grosses roues) — roues cylindriques à jantes, ombre au
  sol, poussière soulevée à vive allure.
- Les balles sont bloquées par la carrosserie (impacts visibles).
- Véhicules visibles sur la mini-carte (gris = libre, vert = conduit).
- Limitation actuelle : la conduite n'est pas synchronisée en ligne
  (les autres joueurs voient le véhicule immobile) ; pas encore de bouton
  tactile dédié — le clavier est requis pour monter à bord.

PASSE 42 · ÉBLOUISSEMENT, FENÊTRES ET FUMÉES DE MARQUAGE
- Regarder vers le soleil (ou la lune) déclenche un éblouissement qui
  envahit l'écran, au maximum à l'alignement exact de la vue.
- Les fenêtres allumées rayonnent d'un halo chaud devant la vitre la nuit.
- Les caisses d'airdrop émettent une fumée de marquage colorée à leur
  rareté : active pendant la descente, elle fume encore ~20 s après
  l'atterrissage — visible de loin comme un vrai point d'intérêt.

PASSE 41 · LUMIÈRES, OMBRES ET PLUIE
- Halos chauds au plafond des bâtiments : invisibles en plein jour, ils
  s'allument à la nuit tombée avec un léger scintillement de néon.
- Sous la pluie : flaques sombres et brillantes posées sur le terrain, avec
  un reflet de ciel qui ondule doucement.
- Ombres des soldats conscientes de l'altitude : décalées au sol comme les
  ombres de bâtiments (soleil venant de l'est) et resserrées quand le
  combattant est en l'air (saut, insertion aérienne).

PASSE 40 · RENDU « CINÉMA » EN PARTIE
- Champ de bataille marqué : cratères d'obus plaqués au relief du terrain
  (disque calciné + liseré de terre retournée), éparses procéduraux
  déterministes (roches, touffes d'herbe sèche, planches de débris).
- Traînées de traceurs lumineux derrière chaque projectile.
- Partant 3D : éclair + volutes de fumée au bout du canon du joueur, et
  éclair visible quand un ennemi ouvre le feu.
- Poussière atmosphérique en suspension qui dérive au vent.
- Post-traitement « cinéma » : vignettage prononcé et grain de film animé,
  plus dense en temps d'orage.
- Lobby plus professionnel : onglets réordonnés et numérotés, barre de
  navigation collante, titres dynamiques par onglet, barre de lancement épurée.

PASSE 39 · MOTEUR EXCLUSIVEMENT 3D (WEBGL)
- L'ancien moteur 2D canvas a été supprimé : tout le rendu du jeu passe
  désormais par le moteur WebGL (RIVERS / ZM3D), solo comme multijoueur.
- WebGL est maintenant obligatoire : un écran d'erreur s'affiche si le
  navigateur ne peut pas initialiser le contexte 3D.
- Nouveautés 3D : caisses de ravitaillement détaillées (couvercle, loquet,
  faisceau d'or), caisses d'airdrop légendaires avec parachute et anneau au
  sol, effets de grenades (fumée, feu, explosions) rendus dans la scène 3D,
  et noms des sites projetés sur le HUD.
- Le killcam est désormais rendu uniquement en 3D.

LIMITES CONNUES DE CETTE PASSE
- WebGL (accélération matérielle) est requis pour jouer.
- Les modes 3D hors survie sont une première adaptation solo : les bots tirent à distance
  via une logique simplifiée, et ne reproduisent pas encore toutes les mécaniques BR historiques.
- La progression/récompense des parties 3D n'est pas encore reliée au système XP/résultats
  historique. Cette intégration reste une étape séparée à réaliser et tester.


MODIFICATION DU PASSE DE COMBAT
- Interface du passe gratuit modernisée avec cartes de récompenses et progression visuelle.
- Ajout d'un onglet Pass Pro de présentation (activation et achats non intégrés).
- Les parcours Pass Chance Classé et Non classé restent accessibles.
