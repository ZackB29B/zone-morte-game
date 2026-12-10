# Structure du projet

```
zone-morte-game/
├── server.js                  # Serveur Express + Socket.IO (point d'entrée : npm start)
├── server/
│   └── online.js              # Module multijoueur (require("./server/online"))
├── public/                    # Racine web servie par Express (express.static)
│   ├── index.html             # Le jeu complet (moteur, rendu ZM3D, HUD, killcam, mémento)
│   ├── js/
│   │   ├── grenades.js        # Système de grenades (window.zmGrenades)
│   │   ├── wiiu.js            # Compatibilité navigateur Wii U (GamePad)
│   │   └── modes/             # Scripts de modes de jeu (br, duel, squad, zombie…)
│   ├── css/
│   │   └── visual-v2.css      # Styles complémentaires
│   ├── audio/                 # Sons et musiques (mp3)
│   ├── native-config.js       # Config pour le build APK (Capacitor)
│   └── wasteland-title-art.svg
├── native/                    # Projet Android Capacitor (workflow APK)
├── tools/
│   ├── supabase-setup.sql     # Schéma Supabase (SQL Editor)
│   └── migrate-users.js       # Migration data/users.json → Supabase (npm run migrate:users)
├── docs/
│   └── STRUCTURE.md           # Ce fichier
├── data/                      # Stockage local de secours (users.json) — non versionné
└── package.json
```

## Notes

- `public/` est servi tel quel : les chemins dans `index.html` sont absolus (`/js/…`, `/css/…`).
- Le workflow Android (`.github/workflows/android-apk.yml`) copie tout `public/` vers `native/www/`.
- `tools/migrate-users.js` : la source par défaut reste `<racine>/data/users.json` même après le déplacement.
