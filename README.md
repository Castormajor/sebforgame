## v1.9.0 — Règles de progression, voix, musiques

- Pour passer au niveau suivant, il faut **vaincre le boss** de fin de niveau (le drapeau repousse sinon).
- Les **vies et les cœurs sont conservés** d'un niveau à l'autre : seulement **+1 vie** offerte par niveau réussi (plafond 5).
- À chaque vie perdue, la voix dit les 5 mots (Puteputepute, Putain, merde, connard, salope), musique quasi coupée pendant ce temps.
- **15 musiques** générées par le jeu : à chaque niveau, un morceau tiré au hasard parmi ceux du décor (jamais le même deux fois de suite), et le morceau de combat à l'entrée de l'arène d'un boss. Réglable par monde dans « 🎵 MUSIQUES » : un morceau fixe, « Auto » ou « Aléatoire » (tous les morceaux), ou sans musique.

## v1.8.0 — Objets drôles et boss de fin de niveau

- **Un objet à ramasser par monde** à la place des cochons : pièce d'or (prairie), pièce néon (nuit), klaxon (rue), croquette-poisson (maison), coquillage (plage), cristal (espace), rubis (volcan).
- **Un boss à la fin de chaque niveau**, à vaincre en lui sautant sur la tête 3 fois quand il est vulnérable. La barrière de sortie s'ouvre à sa défaite.
  - Prairie : le Grand Cochon (inchangé) · Nuit : Comte Chauve-souris · Rue : Candélabre géant · Maison : Chat géant · Plage : Requin-roi · Espace : Cyclope galactique · Volcan : Dragon de lave.
- Niveaux rallongés pour loger les arènes (rue, maison, plage, espace, volcan).

# SebForGameTourette — version PWA

Même jeu que la version Android (6 héros, niveaux 1 et 2, boss, sons chiptune, voix), en application web installable.

## Tester en local
```
cd sebforgametourette-pwa
python3 -m http.server 8080      # ou : npx serve .
```
Puis ouvre http://localhost:8080 (le service worker exige HTTPS ou localhost).

## Mettre en ligne (pour installer sur téléphone)
Il faut un hébergement HTTPS : GitHub Pages, Netlify, Cloudflare Pages ou Vercel (dépose simplement le dossier, aucun build).
- **Android / Chrome** : bouton « Installer l'application » dans le menu, ou menu ⋮ → Installer.
- **iPhone / iPad (Safari)** : Partager → Sur l'écran d'accueil.

## Hors-ligne
Tout est précaché au premier chargement (aucun fichier audio ni image à télécharger). Ensuite le jeu démarre et fonctionne sans réseau.

## Mettre à jour le jeu
Modifie les fichiers, puis **incrémente `VERSION` dans `sw.js`**. Les joueurs verront « Nouvelle version prête » et rechargeront en un tap.

## Progression et défis (v1.2.0)
- Après le choix du héros, un écran de niveaux affiche les étoiles et le meilleur score de ce héros. Le niveau 2 s'ouvre quand n'importe quel héros a fini le niveau 1. Les niveaux 3 à 5 sont annoncés « Bientôt ».
- 3 étoiles par niveau : finir, ramasser 70 % des cochons, puis un défi propre au niveau (niveau 1 : en moins de 2 min 30 ; niveau 2 : sans perdre une vie). Pour valider le niveau 1, il faut avoir perdu au moins une vie (4 vies ou moins) et ne plus avoir qu'1 cœur. Réglages dans `js/progress.js`.
- Tout est sauvegardé sur l'appareil (clé `sebgame.progress.v1`).
- Partage : carte de score en image + code de défi (`SEB-2-21I3V9-12450-K`). Un ami colle le code dans « J'ai un code de défi » : même niveau, mêmes aléas (météores, gravats, tuyaux), et le jeu compare les scores. Aucun serveur.
- Le partage natif (image) marche sur téléphone une fois le jeu hébergé en HTTPS ; sinon le code est copié.

## Look (v1.3.0)
- Héros redessinés en cartoon (formes originales, plus de sprites pixel). Décor de jour en cartoon pastel (niveau 1) et décor néon (niveau de feu actuel).
- Aperçu d'un autre thème sur n'importe quel niveau : ajouter `?look=night`, `?look=day` ou `?look=volcano` à l'adresse.
- Thèmes définis dans `js/renderer.js` (objet `THEMES`).

## Niveaux (v1.4.1)
Ordre de la campagne : La Prairie → La Prairie de nuit → Enfer volcanique. Les niveaux 4 à 6 (la rue, la maison, la plage) sont annoncés.
- **La Prairie de nuit** : même parcours que la prairie, dans le noir. Des candélabres éclairent des zones, entre deux il fait sombre, et 5 ennemis de plus rôdent dans l'ombre. Pour atteindre le drapeau, il faut enclencher l'armoire électrique (touche ↓ à son contact) : tout le niveau se rallume.
- Chaque niveau est défini dans `js/levels.js` (`LEVEL_DEFS` : générateur, thème, règles, 3e étoile). Pour ajouter un niveau : un générateur + une entrée dans `LEVEL_DEFS` et `LEVEL_ORDER`.
- Les codes de défi portent maintenant le nom du niveau (`SEB-NUIT-2R-1234-C`). Les anciens codes à chiffre restent acceptés.

## Contrôles
Tactile : flèches + SAUT. Clavier : ← → bouger, ↓ tuyau, Espace/↑ sauter, Échap menu.

## Différences avec la version Android
- Portrait et paysage gérés ; le monde est mis à l'échelle (hauteur fixe, largeur adaptée).
- Le bouton son coupe la musique et les effets, mais pas la voix. Quand la voix parle, la musique est quasi coupée puis revient en fondu.
- Friction (Max, etc.) indexée sur le temps : même ressenti à 60/120 Hz.
- Icône originale (Grand Cochon couronné) à la place de l'icône Android d'origine.

## Bugs d'origine corrigés (v1.1.0)
- Les météores et tirs du niveau 2 utilisent maintenant leur vitesse verticale (les météores tombent vraiment).
- Le boss tire bien ses deux projectiles à chaque phase de tir.
- Le dialogue de victoire affiche le bon niveau.

## v1.7.0
- **Niveau 6 : L'Espace** (le volcan reste le dernier, niveau 7). Look néon : planètes, planètes à anneaux, astéroïdes.
  - Gravité réduite : sauts plus longs et plus flottants.
  - Îlots d'astéroïdes séparés par le vide (chute = −1 vie), avec des cristaux flottants en marchepied.
  - Extraterrestres à un œil, soucoupes volantes, tourelles laser et une pluie de météorites légère (moitié moins fréquente que dans le volcan).
  - Étoiles : ① finir, ② 70 % des cochons, ③ sans perdre de vie.

## v1.6.0
- **Niveau 4 : La Maison.** Parquet, canapés, étagères. Les chats remplacent les méchants (allers-retours, ils miaulent quand tu passes). Des chaussures traînent (baskets, bottes). De gros chiens et chats gardiens dorment en travers du chemin : on peut monter sur leur dos tant qu'ils dorment, mais « GRRR… » puis ils se réveillent (1 s d'alerte) et mordent.
- **Niveau 5 : La Plage.** Sable, mer à l'horizon, palmiers. Trous d'eau (chute = −1 vie), crabes rapides, mouettes, et des requins qui jaillissent du sable : un aileron fonce vers toi, puis le requin bondit. Saute-lui sur la tête pour l'écraser (+200).
- **Le volcan est maintenant le dernier niveau** (niveau 6). Un teaser « L'espace » reste annoncé.
- Nouveaux sons : miaulement, aboiement, éclaboussure, klaxon, fracas.

## v1.5.0
- **Nouveau niveau 3 : La Rue** (entre la prairie de nuit et le volcan, qui passe niveau 4). Décor de ville en cartoon de jour.
  - Voitures qui arrivent par la droite dans les zones de passage : saute dessus pour rebondir, sinon −1 cœur. Sandy en furie les emboutit.
  - Candélabres : alerte d'une seconde (⚠ + lanterne qui clignote), puis chute vers le joueur. Reste hors de portée ou passe avant.
  - Trous dans la chaussée (chute = −1 vie) et bancs sur lesquels on peut grimper.
  - Étoiles : ① finir, ② 70 % des cochons, ③ sans perdre de vie.
- Volcan : le saut en l'air est rétabli (le héros reste dans l'écran grâce au plafond).
- Le volcan ne s'ouvre plus qu'après la rue.

## v1.4.1
- Sandy a maintenant des cheveux marrons.
- Plafond : le héros ne peut plus sortir de l'écran par le haut, même en enchaînant les sauts.
