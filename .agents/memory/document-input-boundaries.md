---
name: Limites des brouillons et pagination documentaire
description: Pourquoi vérifier ensemble la saisie, le contrat API, le transport HTTP et le contenu réel du PDF.
---

Les limites de saisie, du contrat API, de la validation métier et du parseur HTTP doivent rester compatibles. Un champ long ne doit jamais être tronqué silencieusement. Les marges de transport élargies doivent rester réservées aux opérations documentaires autorisées, sans relever les limites générales de toutes les API.

**Why:** Des essais du moteur de rendu seul ont masqué des refus du vrai formulaire par d’autres limites. Des blocs PDF insécables pouvaient aussi produire un fichier apparemment réussi dont le corps long avait disparu.

**How to apply:** Lors d’un changement documentaire, exercer de vraies requêtes HTTP de taille normale, longue et excessive ; vérifier les erreurs JSON compréhensibles, l’absence de troncature du brouillon et la présence des derniers paragraphes dans le PDF multipage. Ne pas conclure à partir de la seule existence d’un fichier exporté.

L’aperçu intégré doit afficher les pages du véritable PDF produit, sans dépendre d’un lecteur PDF natif du navigateur.

**Why:** Un fichier valide pouvait apparaître comme une simple icône « Open » dans l’iframe, sans montrer les pages, notamment dans les navigateurs de test et sur mobile.

**How to apply:** Garder un rendu PDF côté navigateur avec pagination et un lien vers le fichier original ; vérifier des pixels effectivement dessinés et la navigation entre pages, pas seulement le statut HTTP ou la signature du fichier.

« Un document qui doit faire une seule page ne doit pas en faire deux. » Contrôler aussi les marges et le rendu visuel du fichier final, pas uniquement sa génération.

**Why:** L’utilisateur exige ce contrôle avant de confirmer la qualité des PDF.

**How to apply:** Tester des contenus courts et intermédiaires représentatifs avec comptage des pages et inspection visuelle ; conserver les contenus réellement longs sur plusieurs pages sans perte de texte.
