## v2.26.2

- **Bonus « vie »** : il remplit maintenant les cœurs (5 sur 5) et donne en plus une vie, jusqu'à 5. Si les cœurs sont pleins, il donne seulement la vie. Si les vies sont déjà à 5, il remplit juste les cœurs. Quand tout est déjà au maximum, il rapporte toujours +1000 points.

## v2.26.1

- **Bannière « ✅ Objets »** : elle se cache au changement de monde. Avant, elle restait figée sur le résultat du monde précédent (par exemple « 69/54 ») jusqu'à l'objectif du monde suivant. Le comptage lui-même était juste.
- **Compteur en haut à gauche** : il affiche toujours le total du monde en cours, y compris dans les mondes sans mission (nuit, plage, espace, volcan, PDG), où il montrait le cumul depuis le début.
- **Message de fin de monde** : il nomme le monde terminé (« Monde 3 · La Rue terminé »).

## v2.26.0

- **Objets à ramasser** : 75 % pour tous les mondes, 55 % pour la prairie, la plage et le parc (ceux dont la 3e étoile est un chrono). Les objets restent tous atteignables (contrôle de portée fait sur chaque monde).
- **Lanterne de la prairie** : le message dit ce qu'il reste à faire (objet caché, boss) au lieu de « fonce au drapeau ».
- **Mode enfant** : les clés USB de la tour ne bloquent plus l'ascenseur, et l'annonce de début de monde ne parle plus de conditions.
- **Musique** : elle accélère jusqu'à +25 % pendant les 30 dernières secondes du chrono de 4 minutes. Pas de changement pour la musique du boss ni en mode enfant.
- **Pièges qui tournent en boucle** : les rayons tracteurs des vaches sont silencieux, avec un petit son doux quand ils t'attrapent. Les flammes et vapeurs ne s'entendent que de près.
- **Pause** : récapitulatif du monde, des 3 étoiles avec leur état, des conditions pour ouvrir la porte et de l'objet caché. En mode enfant : seulement « Vaincre le boss ».
- **Concepteur** : assis sur une vraie chaise de bureau à roulettes, il fonce en roulant vers toi (attaque principale). Les textes ne s'affichent plus à l'envers, y compris le « $ » du PDG.

## v2.25.4

- **Mode enfant : porte de fin libre.** Il n'y a plus qu'une seule condition pour passer la porte : avoir vaincu le boss. Plus de pièces à réunir, de mission, d'objet caché, d'interrupteur ni de clavier à code. Le mode normal ne change pas.

## v2.25.3

- **Vortex : fin de l'écran blanc.** Après la prise du vortex, le flash blanc ne s'éteignait jamais et couvrait le jeu, dans ce monde puis dans le suivant. Il se décompte maintenant à chaque image et repart à zéro à chaque monde.
- **Vortex visible** : il apparaît dans l'écran, près de toi, sur un sol sans ressort ni piège. Un bandeau « 🌀 VORTEX OUVERT » prévient, et une flèche bleue clignote au bord de l'écran s'il passe hors champ.
- **Porte de fin** : quand il te manque une condition, le message de refus passe devant tous les autres bandeaux (lanterne prête, objectifs, etc.).
- **Nouveau monde** : l'annonce « objectifs remplis » et la flèche du boss repartent aussi de zéro à chaque monde.

## v2.25.2

- **Bon de 15 €** : il ne se gagne qu'une fois. Aux victoires suivantes, l'écran indique seulement que le bon a déjà été gagné (prénom, date, code).

## v2.25.1 — Récompense et combat du Concepteur

- **Étoile et récompense** : la 1re étoile de la tour s'appelle maintenant « Battre le Concepteur : 15 € à gagner ». Quand tu bats le Concepteur (hors mode enfant), l'écran de victoire affiche le bon : prénom (demandé une seule fois), date et code unique. Le même bon est réaffiché aux victoires suivantes.
- **Vérification** : en mode test (5 appuis sur la ligne de version), le tableau des étoiles a un bouton « VÉRIFIER UN BON » : prénom, date, code, et il répond valide ou invalide.
- **Combat** : le Concepteur n'a plus que 5 coups. Il est plus rapide à l'exécution et fonce sur toi sur sa chaise à roulettes (signal « IL FONCE ! » avant). Il garde ses lancers (ordinateurs, tablettes, crayons) et ses tics.
- **Écran géant** derrière lui : « CONCEPTEUR OS » au calme, le nom de l'attaque en rouge quand il prépare un tic, « ERREUR 500 » en bleu quand il est vulnérable.

## v2.25.0 — La Tour du Concepteur refaite en 5 étages

La tour n'est plus un seul monde découpé en salles : ce sont cinq étages, chacun avec son décor.

- **Les étages** : 0 Accueil (comptoir, plantes, portes tournantes, sol mouillé, robot de ménage) · 1 Bureaux high-tech (open space, imprimantes qui sautent, lasers, caisses qui tombent) · 2 Salle des serveurs (baies à LED, gros ventilateurs qui soufflent par séquences, arcs électriques) · 3 IA et robots (écrans-visages, robots patrouilleurs, nuages qui clignotent) · 4 Bureau du Concepteur (boiseries, portraits de tous les héros, grande fenêtre sur la ville). La gravité réduite a disparu.
- **Clés USB** : une par étage, de 0 à 3, compteur « 🔑 x / 4 ». Il n'y en a pas à l'étage 4. Pas de retour en arrière : un étage quitté est fermé.
- **Ascenseur** : devant la porte, appuie sur ↓. Il faut la clé de l'étage. Scène de 5 secondes : lecture de la clé, « ACCÈS AUTORISÉ », cabine qui monte avec le numéro d'étage, son d'ascenseur et « ding » à l'arrivée.
- **Deux boss séparés** : l'IA garde l'étage 3 (4 coups, elle bloque l'ascenseur tant qu'elle n'est pas vaincue), puis le Concepteur seul à l'étage 4 (9 coups). Le Concepteur est assis sur une chaise de bureau à roulettes et balance ordinateurs, tablettes et crayons en plus de ses tics (téléportation, gravité ×2, rafale).
- **Étoiles** : le contrôle se fait en silence dans l'ascenseur 3 → 4. Pas assez d'étoiles : à l'arrivée, le Concepteur marche vers toi en riant et te jette par la fenêtre. Écran du bouclier, retour à la liste des mondes, tour remise à zéro (étoiles et records gardés). Assez d'étoiles : vrai combat.
- **Perdre une vie** : retour au début de l'étage en cours. **Plus de vie** : retour à la liste des mondes ; à la relance, la tour propose de reprendre 2 étages plus bas (au minimum l'étage 0), avec 5 vies. Contre le Concepteur, la dernière vie perdue te fait aussi sortir par la fenêtre.
- **Mode enfant** : aucun contrôle d'étoiles, pas de fenêtre ; après une partie perdue, reprise à l'étage atteint.
- **Drones** : aux étages 1, 2 et 3 (pas à l'accueil, pas chez le Concepteur).
- Plus d'objet caché dans cette tour : on ne peut pas revenir en arrière, il aurait pu bloquer la porte finale.

## v2.24.0

Correctifs et étoiles (suite à tes tests).

- **Vortex** : le dessin du vortex faisait planter l'affichage dès qu'il apparaissait (boss vaincu, objectifs remplis) : tous les personnages disparaissaient. Corrigé.
- **Rue** : plus de banc sous la plateforme de briques des feux (on ne pouvait plus sauter dessous). La pièce du banc, prise dans le cube, disparaît avec lui.
- **Écrasements** : tous les ennemis écrasés sont maintenant comptés (ennemis normaux, requins, étoile et rage de Sandy, débris). Avant, seuls les oiseaux comptaient : la 3e étoile de la rue était quasi impossible.
- **Étoile « sans perdre une vie »** : une vie gagnée en route n'efface plus une mort (on compte les vraies morts).
- **Flammes (volcan)** : boules de feu et braises comptent aussi comme flammes touchées.
- **Étoile des objets** : on ne compte que les vrais objets (pièces + blocs mystère qui donnent une pièce). Les briques cassées, les écrasements et les blocs à pouvoir n'y entrent plus, ni au total ni à la collecte.
- **Seuils** : 55 % à la prairie, à la plage et au parc (mondes avec une étoile de temps) ; 70 % au cimetière et aux vaches (au lieu de 100 %) ; 60 % à l'espace ; 70 % ailleurs.
- **Affichage** : badge vert « ✅ Objets 58 % · 32/55 » (avec pulsation et jingle) quand l'objectif est atteint ; pourcentage et objectif dans l'écran de pause ; « 62 % (objectif 55 %) · 34/54 objets » à la fin du niveau. Rien de tout ça en mode enfant.

## v2.23.1

- Correction : le héros pouvait rester invisible (transparent) après avoir quitté un niveau en pleine entrée dans la porte. La transparence est maintenant remise à zéro à chaque chargement de niveau.

## v2.23.0 — Mode enfant désactivé par défaut, créatures du volcan, drones qui tirent

- **Mode enfant** : désactivé par défaut (donc chrono de 4 minutes et bouclier d'étoiles actifs). Il ne s'active que si tu appuies sur le bouton.
- **Volcan** : petit dragon (il gonfle et clignote, puis crache une courte boule de feu en cloche), monstre de lave (fond en flaque inoffensive, puis se reforme), golem de roche (1er saut : étourdi, 2e saut : il s'écroule), diablotin de braise (petits sauts, brève traînée de braise qui brûle).
- **Tour du Concepteur** : les drones des salles 2 à 5 tirent un projectile visé, après un signal rouge clignotant de 0,7 s.

