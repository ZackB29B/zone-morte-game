LOBBY v7 : en-tete compact, defis/passes sous la config (ils etaient dans l en-tete), barre JOUER toujours visible avec resume du mode, bouton Changer d appareil retire.
DETECTION AUTO PC/MOBILE : un seul bouton Jouer, mode tactile ou clavier/souris choisi automatiquement.
KILLCAM v5 : tirs/impacts, sang, secousse, gaz, ralenti final, carte du tueur, ESPACE pour passer.

ZONE MORTE + SUPABASE · PASSE 38

FICHIERS
- server.js : serveur Express/Socket.IO et connexion Supabase côté serveur
- server/online.js : fonctionnalités multijoueur (module serveur)
- public/index.html : jeu
- public/js/ : scripts du jeu (grenades, compat Wii U, modes dans js/modes/)
- public/css/ : styles complémentaires
- public/audio/ : sons et musiques
- tools/supabase-setup.sql : schéma Supabase idempotent à exécuter dans SQL Editor
- tools/migrate-users.js : migration sécurisée des comptes depuis data/users.json
- docs/STRUCTURE.md : arborescence détaillée du projet
- .env.example : exemple sans clé secrète

1) SUPABASE
- Ouvre ton projet Supabase.
- Va dans SQL Editor > New query.
- Copie le contenu de tools/supabase-setup.sql, puis clique Run.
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
Pour migrer un ancien fichier data/users.json vers Supabase, après avoir exécuté tools/supabase-setup.sql et configuré les deux variables ci-dessus :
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

LIMITES CONNUES DE CETTE PASSE
- Le multijoueur en ligne utilise encore l'ancien moteur 2D et son protocole réseau.
- Les modes 3D hors survie sont une première adaptation solo : les bots tirent à distance
  via une logique simplifiée, et ne reproduisent pas encore toutes les mécaniques BR historiques.
- La progression/récompense des parties 3D n'est pas encore reliée au système XP/résultats
  historique. Cette intégration reste une étape séparée à réaliser et tester.


MODIFICATION DU PASSE DE COMBAT
- Interface du passe gratuit modernisée avec cartes de récompenses et progression visuelle.
- Ajout d'un onglet Pass Pro de présentation (activation et achats non intégrés).
- Les parcours Pass Chance Classé et Non classé restent accessibles.
