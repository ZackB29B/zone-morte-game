WASTELAND — enveloppe Android Capacitor

Le dossier native/ sert à compiler l'application Android. Le gameplay n'est pas une copie séparée :
le workflow copie à chaque build le contenu actuel de public/ dans native/www/. Ainsi, les cartes,
les modes, les réglages, les animations, les corrections et l'interface restent synchronisés
avec la version du jeu publiée sur Chrome.

Chaque push qui modifie public/ ou native/ déclenche la compilation de l'APK dans GitHub Actions.
Le fichier zone-morte.apk est publié dans la Release apk-latest du dépôt.

Compilation manuelle : GitHub > Actions > Android APK > Run workflow.
