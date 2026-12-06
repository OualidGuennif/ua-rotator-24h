# UA Rotator 24h — Extension Firefox

Extension Firefox simple, lisible et sans aucune dépendance externe qui change automatiquement votre User-Agent **au maximum toutes les 24 heures**, sans dégrader la navigation.

## Fonctionnement

- **12 choix équilibrés (4 navigateurs × 3 dernières versions stables)** :
  - **Chrome**, **Edge**, **Firefox** (macOS ou Linux ARM `aarch64`)
  - **Safari** (macOS uniquement, pour rester 100 % réaliste)
- **Jamais plus de 24h, jamais deux fois le même** : la rotation est vérifiée par alarme exacte, au démarrage de Firefox et juste avant chaque requête HTTP sortante.
- **Navigation fluide** :
  - L'en-tête HTTP `User-Agent` et les propriétés JavaScript (`navigator.userAgent`, `platform`, `appVersion`, `vendor`, `oscpu`, `userAgentData`) sont toujours cohérents dès `document_start`.
  - **Exclusion par site en 1 clic** dans la popup si un site précis préfère votre vrai Firefox.
  - Les domaines système Mozilla (`addons.mozilla.org`, `accounts.firefox.com`) ne sont jamais touchés.
- **Sécurité & transparence** :
  - **100 % hors-ligne** : l'extension ne fait aucune requête réseau, zéro télémétrie (`data_collection_permissions: ["none"]`).
  - **0 dépendance npm**, aucun code minifié ou obfusqué, aucun `eval()`.
  - Toutes les versions sont mises à jour automatiquement côté GitHub Actions via les sources officielles (Google, Microsoft, Mozilla, MDN).

---

## Structure du projet

```text
manifest.json                  Configuration Firefox (Manifest V3)
background.js                  Moteur de rotation 24h + interception HTTP
data/catalog.js                Liste des 4 navigateurs × 3 versions + tirage aléatoire
profiles/*.js                  Scripts statiques générés (injection synchrone document_start)
popup/                         Interface de l'extension (HTML / CSS / JS)
scripts/update-versions.mjs    Récupère les 3 dernières versions officielles (Node natif)
scripts/generate-profiles.mjs  Génère les fichiers profiles/*.js depuis data/catalog.js
scripts/test.mjs               Tests automatisés (0 dépendance)
scripts/build-xpi.sh           Construit l'archive dist/ua-rotator-24h.xpi
.github/workflows/             Mise à jour hebdomadaire + signature AMO automatique
```

---

## 1. Tester tout de suite dans Firefox

1. Ouvrez `about:debugging#/runtime/this-firefox` dans Firefox.
2. Cliquez sur **« Charger un module complémentaire temporaire… »**.
3. Sélectionnez `manifest.json`.
4. Vérifiez le résultat sur [whatismybrowser.com](https://www.whatismybrowser.com/).

> Si `privacy.resistFingerprinting` est activé sur `true` dans `about:config`, Firefox masque certaines propriétés JS. Laissez-le sur `false` (valeur par défaut) pour voir le User-Agent personnalisé partout.

---

## 2. Activer la mise à jour & signature automatique (Mozilla AMO)

Le workflow [`.github/workflows/auto-update.yml`](.github/workflows/auto-update.yml) tourne automatiquement **chaque lundi à 07h00 UTC** (et peut être lancé à la main dans l'onglet **Actions**). Il vérifie les nouvelles versions stables, lance les tests, met à jour le dépôt et publie automatiquement sur Mozilla AMO.

Pour activer la signature automatique :

1. Créez vos clés API gratuites sur [addons.mozilla.org/developers/addon/api/key/](https://addons.mozilla.org/developers/addon/api/key/).
2. Dans ce dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**, ajoutez :
   - `AMO_JWT_ISSUER` *(JWT issuer)*
   - `AMO_JWT_SECRET` *(JWT secret)*
3. *(Optionnel)* Dans **Variables**, ajoutez `AMO_CHANNEL` :
   - `listed` *(par défaut)* : publication publique sur Firefox Add-ons (mises à jour automatiques directement via Firefox).
   - `unlisted` : auto-distribution privée (un `.xpi` signé est attaché dans les artefacts GitHub Actions à chaque nouvelle version).
4. Allez dans **Actions → Mise à jour auto des User-Agents & signature AMO → Run workflow** et cochez **`force_sign`** pour signer la première version immédiatement.

---

## Commandes locales

```bash
# Mettre à jour les 3 dernières versions depuis les APIs officielles
node scripts/update-versions.mjs

# Lancer les tests
node scripts/test.mjs

# Générer le paquet .xpi dans dist/ua-rotator-24h.xpi
./scripts/build-xpi.sh
```
