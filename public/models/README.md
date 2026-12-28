# Modèles 3D

- `Soldier.glb` : personnage « Vanguard » (Mixamo), tel que distribué dans les exemples de three.js (r160, https://github.com/mrdoob/three.js/tree/r160/examples/models/gltf). Le code de three.js est sous licence MIT ; les personnages/animations Mixamo sont utilisables dans des projets selon les conditions d'Adobe Mixamo, mais pas redistribuables seuls. Licence à confirmer avant toute exploitation commerciale ; remplaçable par n'importe quel GLB humanoïde au squelette `mixamorig:*`.
- `public/vendor/three/` : three.js r160 (MIT) auto-hébergé.
- `Soldier_meshy.glb` : soldat généré avec Meshy (maillage texturé, sans squelette). `rivers-humanoids.js` lui crée un squelette à partir de celui de `Soldier.glb` et calcule les poids de peau au chargement ; si le fichier manque, le soldat de base est utilisé. Vérifie les conditions de licence de ton plan Meshy pour un usage commercial.
