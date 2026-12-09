# Mon Budget Ultimate 3.0

Application de budget personnel pour Safari/iPhone et navigateur récent. Application web statique, sans compte, sans abonnement, sans API bancaire, sans télémétrie et sans dépendance de production. Les relevés et les données de budget restent dans le stockage local du navigateur utilisé. Rien n'est synchronisé entre appareils.

## Avant de changer de version

1. **Sur l’iPhone, ouvre Mon Budget V2.2 depuis l’icône qui contient tes données**, puis sauvegarde la base en JSON dans Fichiers. Garde cette copie hors du dépôt GitHub.
2. Pour un essai avant publication, utilise un **autre domaine HTTPS** ou un serveur local de test, et seulement une sauvegarde fictive. Un autre chemin sous le même domaine n’isole pas le stockage du navigateur.
3. Déploie seulement après validation, sans supprimer l’application installée ni effacer les données du site. La version Ultimate peut lire la base locale V2.2 si elle est visible depuis ce même contexte. Sinon, utilise **Import & sauvegarde → Vérifier la sauvegarde**, puis confirme le remplacement.
4. Vérifie le nombre de comptes, d’opérations, de crédits et d’objectifs après restauration. Rouvre l’application pour confirmer que les écritures sont toujours présentes. Conserve la sauvegarde d’origine.

Ultimate écrit dans une nouvelle clé locale et ne modifie pas la clé V2.2. Une restauration validée peut être annulée via **Restaurer la copie précédente** si le stockage est disponible. La V2.2 n’affichera pas les modifications faites dans Ultimate en cas de retour à l’ancien code ; garde un export des deux versions.

## Importer le Crédit Agricole

- Exporte **la période la plus large disponible** pour chaque compte, en CSV. Aucun fichier séparé par mois n’est nécessaire. La banque détermine l’historique qu’elle permet de télécharger.
- Dans l’application, choisis le compte avant de choisir son CSV. Contrôle les totaux d’import, les lignes ignorées et les catégories. En cas d’en-tête inhabituel, corrige le mappage. Importe le CSV ici dans l’application, pas dans ChatGPT et pas dans GitHub.
- Les mouvements apparaissent au mois de la **date d’opération**, y compris lorsque plusieurs années se chevauchent. L’application écarte les doublons probables par compte avec leur multiplicité, mais des écritures indiscernables sans identifiant bancaire peuvent demander une vérification.
- Les virements internes probables sont suggérés sur des comptes distincts. Ils restent dans les opérations de leurs comptes et ne sont écartés du bilan que lorsque les deux lignes sont appariées.
- Exporte régulièrement un JSON. La suppression des données Safari ou de l’application installée peut effacer tes données locales. L’espace de stockage varie selon l’appareil ; si le navigateur n’a plus de place, l’import est refusé sans annoncer un succès. Le CSV est limité à 20 Mo et 100 000 lignes avant application du quota du navigateur.

## Ce que calcule l’application

Les enveloppes sont des plafonds mensuels par catégorie avec alerte visuelle à partir de 80 %. Les salaires, abonnements et charges détectés restent des estimations et n’ajoutent aucune opération. La projection démarre le mois suivant à partir du solde de départ saisi. Elle utilise les récurrences, les écritures futures connues et une estimation des dépenses variables ; ce n’est ni un solde bancaire ni une garantie. Les crédits et placements sont suivis manuellement. Le simulateur de crédit ne prend pas en compte l’assurance, les frais ni les indemnités. Les alertes s’affichent dans l’application, pas en notification push.

## Déploiement statique

Le ZIP contient à la racine `index.html`, `style.css`, `sw.js`, `manifest.webmanifest`, les icônes, `.nojekyll` et `src/`. Mets-les ensemble à la racine du dossier publié par GitHub Pages, en préservant `src/` et les noms de fichiers. Le site doit être servi en HTTPS, et les fichiers `.mjs` en JavaScript. Le service worker met en cache les fichiers de l’application après le premier chargement réussi ; un fichier HTML ouvert dans l’aperçu Fichiers ne remplace pas l’hébergement.

Sur iPhone, ouvre l’adresse dans Safari puis utilise **Partager → Sur l’écran d’accueil**. Pour une installation existante, commence par la sauvegarde, puis ferme et rouvre l’application après la publication. La première navigation après mise à jour peut encore afficher les anciens fichiers le temps que le nouveau cache soit prêt.

## Vérification

Dérivée du code V2.2 du dépôt Gstensor/Mon-budget, révision `bf45cc5`. Aucun changement n’a été envoyé sur GitHub.

- `node --test tests/*.test.mjs` : montants, dédoublonnage par compte, import multiannuel, rapprochement, projections, sauvegarde V2.2, restauration et échecs de stockage.
- Pour le test navigateur : sers ce dossier avec `python3 -m http.server 8751`, installe Playwright et Chromium pour les tests uniquement, puis lance `node tests/browser.cjs`. Optionnel : `MB_URL` (adresse de test), `CHROMIUM` (binaire local), `MB_BROWSER=webkit` (moteur Playwright WebKit) et `MB_SERVER_PID` (arrêt du serveur de test pour vérifier réellement le hors connexion).
- La vérification navigateur a été passée sous Chromium et WebKit avec un profil mobile et des données fictives. Un iPhone physique avec Safari, le quota de cet appareil et un export bancaire réel restent à valider avant publication.
