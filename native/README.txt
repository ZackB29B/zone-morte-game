WASTELAND — application Android

Le dossier native/ sert à compiler l'application Android. À chaque compilation, le workflow
copie le contenu actuel de public/ dans native/www/. Le jeu Android reprend donc les fichiers
du jeu web au moment du build, sans maintenir une deuxième version du gameplay.

Identité Android
- Nom : WASTELAND
- Identifiant : com.zonemorte.app

Signature de production
Pour produire une APK de publication et un Android App Bundle (AAB) signés, un responsable
du projet doit créer une clé de signature dédiée et ajouter ces quatre secrets dans
GitHub > Settings > Secrets and variables > Actions :
- ANDROID_KEYSTORE_BASE64 : contenu du fichier keystore encodé en Base64
- ANDROID_KEYSTORE_PASSWORD : mot de passe du keystore
- ANDROID_KEY_ALIAS : alias de la clé
- ANDROID_KEY_PASSWORD : mot de passe de la clé

Ne jamais placer ces mots de passe ou le fichier de clé dans le dépôt GitHub, dans le code,
dans une capture d'écran ou dans un message. Conserver une copie de sauvegarde sécurisée
du keystore : perdre la clé peut empêcher de publier des mises à jour sous la même identité.

Sans ces quatre secrets, le workflow fabrique uniquement une APK de test non destinée à la
distribution publique. Avec les secrets, il fabrique une APK release signée et un fichier AAB
pour une éventuelle publication Google Play.

La signature ne contourne pas Family Link ni aucune restriction Android. Le parent ou
responsable doit autoriser l'installation selon les paramètres du compte et de l'appareil.
La publication Google Play demande aussi la configuration de la fiche, de la classification
du contenu, de la politique de confidentialité et des contrôles requis par Google.

Compilation manuelle : GitHub > Actions > WASTELAND Android APK > Run workflow.
