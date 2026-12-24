## v2.29.2

Matt : la sieste ne le protège plus que pendant ses 2 premières secondes. Ensuite il redevient vulnérable (la bulle de sieste passe du bleu à l'orange et « Plus protégé ! » s'affiche). Il suffit de bouger puis de se rendormir pour retrouver 2 secondes de protection.

## v2.29.1

Les étoiles se jugent maintenant partie par partie.

- Chaque partie terminée en mode normal donne les étoiles dont les conditions sont remplies dans cette même partie. Pour avoir les 3, il faut tout réussir d'un coup.
- Le monde garde la meilleure partie : celle qui a le plus d'étoiles, ou à étoiles égales le meilleur score. Le score affiché est celui de cette partie.
- Les étoiles déjà gagnées restent en place et ne changent que si une partie fait mieux.
- Mode enfant : toujours 0 étoile. Il débloque le monde suivant, et le score ne compte que si aucune étoile n'est sauvegardée.
- L'écran de fin indique quand la sauvegarde reste inchangée.

## v2.29.0

Grosse version de test : les étoiles, la Tour, l'escape game et l'hôpital changent.

**Étoiles et bouclier**
- Le bouclier du Concepteur tombe à 40 étoiles sur 42 (les 14 premiers mondes, 3 étoiles chacun). L'étoile du Concepteur ne compte pas dans ce total.
- Le monde 15 n'a plus qu'une étoile : battre le Concepteur.
- Vaches : la 3e étoile devient « Battre le boss en étant touché 1 fois maximum ».
- Les étoiles ne se gagnent qu'en mode normal. Terminer un monde en mode enfant débloque toujours le suivant. Le mode est figé pendant la Tour, et l'écran du bon affiche « mode normal ».
- Correction : le bouclier lisait tes étoiles au lancement de la partie. Il les lit maintenant à l'ascenseur, ce qui règle le « il t'en manque 0 ».

**La Tour du Concepteur**
- Plus de clé posée sur une plateforme. Chaque étage (0 à 3) cache sa clé USB dans un ennemi tiré au sort, qui la lâche en tombant. Si tu perds une vie, le porteur est retiré au sort.
- Un faux robot voleur par étage file avec une petite clé visible. Le battre affiche « Fausse clé ! ».
- Environ un tiers d'ennemis en plus au sol, et un robot sur trois est blindé : il faut sauter deux fois dessus.
- Les drones visent une seule fois, avec une ligne rouge et un clignotement, puis tirent droit : on peut esquiver.
- Ascenseur : la musique du jeu s'arrête, une musique d'ascenseur tirée au hasard parmi trois joue pendant 10 secondes, puis le « ding ».
- Aucun chrono sur les étages.

**Monde 14, l'escape game**
- Le clavier ne donne plus aucun indice : les chiffres se retiennent. Une fois la feuille du boss lâchée, l'ordre des couleurs reste affiché en haut de l'écran. Fermer le clavier pour aller vérifier ne coûte aucun cœur.
- Caméras de surveillance avec un faisceau qui balaie le sol. Être repéré lance une alarme de 10 secondes : des robots de sécurité arrivent. Écraser une caméra coupe son faisceau. Pas d'alarme en mode enfant.
- Lasers plus nombreux (alerte avant chaque tir) et quatre faux indices qui ne donnent aucun chiffre.

**Monde 13, l'hôpital**
- Les brancards foncent plus vite, avec un feu rouge qui clignote sur le bord de l'écran juste avant.
- Une infirmière sur deux lance des seringues en cloche, avec un clignotement avant le tir.
- Une ambulance traverse de temps en temps : sirène et cloche, puis elle accélère un instant. Son toit sert de trampoline.

## v2.28.2

- **Centre de soins (monde 12)** : deux des trois nuages de vapeur à tenir étaient posés en plein milieu d'une flaque, ce qui rendait la 3e étoile « Ne glisser sur aucune flaque » impossible. Les flaques sont maintenant décalées : elles restent à 3 cases au moins de chaque nuage.

