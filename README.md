# MON STYLISTE

Ton styliste personnel sur iPhone : dressing numérique, tenues composées par le styliste, composition libre avec avis argumenté, tendances, historique. **Zéro abonnement, zéro API payante, données 100 % sur l’iPhone.**

---

## 1. Installer l’app sur ton iPhone (gratuit, ~10 minutes, une seule fois)

L’app est une *Progressive Web App* : elle s’installe depuis Safari, s’ouvre en plein écran avec sa propre icône et fonctionne hors connexion. On l’héberge gratuitement sur **GitHub Pages**.

1. Crée un compte gratuit sur <https://github.com> (si tu n’en as pas).
2. Crée un nouveau dépôt nommé `mon-styliste` (public : GitHub Pages est gratuit pour les dépôts publics ; ton dressing n’y est **jamais** envoyé, seul le code de l’app y est).
3. Envoie ce dossier dans le dépôt :
   ```bash
   cd mon-styliste
   git remote add origin https://github.com/<ton-identifiant>/mon-styliste.git
   git push -u origin main
   ```
4. Sur GitHub : **Settings → Pages → Source : GitHub Actions**.
5. Le workflow « Publier MON STYLISTE » se lance (onglet *Actions*). Après ~2 minutes, ton app est en ligne à l’adresse
   `https://<ton-identifiant>.github.io/mon-styliste/`
6. Sur l’iPhone, ouvre cette adresse **dans Safari**, touche **Partager** (carré avec flèche) → **« Sur l’écran d’accueil »** → **Ajouter**.

C’est tout : l’icône MON STYLISTE apparaît sur ton écran d’accueil. Chaque matin, GitHub met à jour automatiquement le fil de tendances (gratuit).

> Pour l’appareil photo, Safari te demandera l’autorisation la première fois. Tu peux aussi importer plusieurs photos d’un coup depuis ta galerie.

## 2. Lancer en local (développement)

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests du moteur de stylisme
npm run build      # version de production dans dist/
npm run trends     # récupère les flux RSS publics → public/trends.json
```

Pour tester sur l’iPhone sans publier : `npm run build && npm run preview`, puis ouvre l’adresse réseau affichée (même Wi-Fi). Attention : sans HTTPS, Safari n’active pas le mode hors ligne ; la version publiée sur GitHub Pages, elle, est en HTTPS.

## 3. Ce qui fonctionne réellement (et gratuitement)

| Fonction | État | Comment |
|---|---|---|
| Dressing (ajout photo, fiches, catégories, recherche, filtres couleur/style/dispo, doublons, indisponibles, modification, remplacement de photo, suppression) | ✅ complet | IndexedDB sur l’iPhone |
| Couleurs d’un vêtement (principale + secondaires, nom en français) | ✅ fiable | analyse d’image locale (k-means en espace Lab, détourage du fond) |
| Catégorie / type / matière / motif | ⚠️ estimation | silhouette (jambes, manches, proportions), texture ; **toujours à confirmer** en un geste. Fiable pour pantalons, chaussures, manteaux ; t-shirt vs chemise vs pull reste à préciser |
| Marque / référence | ✅ saisie manuelle | jamais inventées |
| Styliste automatique : occasion, météo ressentie, demande libre, 1 tenue + 2 alternatives, explication, note /10, affinages (autre, plus élégante, plus décontractée, plus originale, plus sobre, similaire) | ✅ complet | moteur de stylisme local (voir §4) |
| Composition libre + avis honnête + suggestions applicables + questions (fonctionne ? améliorer ? chaussures ? veste ? plus élégant/décontracté ?) | ✅ complet | même moteur |
| Apprentissage des goûts (J’adore / J’aime bien / Correct / Je n’aime pas) | ✅ | poids appris par pièce, paire de pièces, couleur, style |
| Préférences initiales : couleurs foncées, pas de jaune, priorité à tes goûts | ✅ | modifiables dans le profil |
| Photo d’une tenue portée | ✅ complémentaire | lecture des couleurs haut/bas/chaussures + rapprochement avec ton dressing ; ne juge pas finement coupe et matières |
| Historique, favoris, tenues portées, « La reporter » | ✅ | anti-répétition des propositions |
| Tendances : repères de saison (hors ligne) + actualités datées et sourcées | ✅ | flux RSS publics récupérés une fois par jour par GitHub Actions ; lien vers l’article original |
| « Quelles tendances adopter avec mes vêtements ? » | ✅ | rapprochement tendances ↔ dressing, sans jamais passer avant tes goûts |
| Export / restauration / suppression totale | ✅ | fichier `.json` partageable (Fichiers, AirDrop, iCloud Drive) |
| Hors connexion | ✅ | tout sauf l’actualisation des actualités |

### Ce qui n’est **pas** inclus (et pourquoi)
- **Pas de modèle de langage (type ChatGPT/Claude) dans l’app** : cela nécessiterait une API payante. Ton abonnement Claude ne couvre pas l’API pour une application indépendante. Le « styliste » est un moteur expert écrit pour l’app : il raisonne, justifie et apprend, mais il ne converse pas librement. La demande libre comprend les mots-clés (occasion, météo, « avec mon pull bleu marine », « sans jean », « élégant »…).
- **Pas de reconnaissance d’image par IA avancée** : les services précis (Google Vision, etc.) sont payants ou envoient tes photos à des tiers. L’analyse locale est gratuite et privée, mais demande une confirmation de la catégorie.
- **Pas de météo automatique** : volontaire (choix simple chaud / agréable / froid).

Si un jour tu souhaites une IA conversationnelle, l’architecture le permet (module `engine/`), mais cela impliquerait une clé API **payante** : je ne l’ai pas activée.

## 4. Le moteur de stylisme (`src/engine/`)

Chaque tenue est évaluée sur 9 critères pondérés, chacun produisant des explications en français :
1. **Harmonie des couleurs** : neutres vs couleurs, une seule couleur d’accent, teintes voisines, complémentaires adoucies, motifs (un seul à la fois).
2. **Contrastes** : clair/foncé entre haut et bas, ton sur ton assumé, pièce claire visible sous une veste.
3. **Matières** : double denim, lin et laine, technique avec tailleur, jeux de matières.
4. **Coupes et proportions** : ample + ample, superpositions impossibles (chemise sous col roulé)…
5. **Cohérence de style** : compatibilité des registres (chic, casual chic, streetwear, sport…).
6. **Saison et météo** : chaleur cumulée des couches, pièces hors saison.
7. **Occasion** : niveau d’élégance visé, affinités de style.
8. **Chaussures** : registre, ceinture assortie, boots et short…
9. **Tes goûts** : couleurs foncées, couleurs refusées, apprentissage.

Un défaut rédhibitoire plafonne la note (une tenue n’est pas « bonne en moyenne » si un point est grave). La génération échantillonne des centaines de combinaisons, les optimise pièce par pièce, puis choisit 3 propositions **différentes** en pénalisant les pièces répétées et les tenues récentes. Les tendances n’apportent qu’un bonus de classement léger (réglable, jamais au-dessus de tes goûts).

## 5. Architecture

```
src/
  lib/       types, catalogue mode, couleurs (Lab, noms FR), analyse d’image, stockage IndexedDB + sauvegarde
  engine/    score.ts (évaluation), generate.ts (tenues), critique.ts (avis/questions),
             parse.ts (demande libre), profile.ts (apprentissage), explain.ts
  trends/    repères intégrés + lecture du flux public
  screens/   Accueil, Dressing, Ajout, Fiche, Styliste (auto + composition), Tendances, Profil, Historique, Photo portée
  components/ composants d’interface
scripts/     fetch-trends.mjs (RSS → trends.json), make-icons.mjs
.github/workflows/deploy.yml   publication + actualisation quotidienne
```

Stack : React 18, TypeScript, Vite, vite-plugin-pwa (service worker Workbox), idb, zustand. Polices Cormorant Garamond et Inter embarquées (aucun appel à Google Fonts).

## 6. Confidentialité et sécurité
- Photos, dressing, tenues et profil restent dans le stockage local de l’iPhone (IndexedDB) ; l’app demande un stockage persistant.
- Politique de sécurité (CSP) stricte : l’app **ne peut techniquement se connecter qu’à son propre site** (pour lire `trends.json`). Aucune photo ne peut partir ailleurs.
- Aucune clé API, aucun compte, aucun traceur.
- Import de sauvegarde validé strictement avant toute écriture ; suppression totale en double confirmation.
- ⚠️ Safari peut effacer les données d’un site **non installé** et inutilisé pendant plusieurs semaines : installe l’app sur l’écran d’accueil et exporte une sauvegarde de temps en temps.

## 7. Sources des tendances
Flux RSS publics : GQ, Esquire, Permanent Style, Put This On, Highsnobiety, Fashionista (liste dans `scripts/fetch-trends.mjs`). Une requête par flux et par jour ; seuls titre, lien, date, source et un court extrait sont conservés ; la lecture se fait chez l’éditeur. Un flux indisponible est ignoré.
