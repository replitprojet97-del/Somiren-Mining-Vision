---
name: Limites des brouillons et pagination documentaire
description: Pourquoi vérifier ensemble la saisie, le contrat API, le transport HTTP et le contenu réel du PDF.
---

Les limites de saisie, du contrat API, de la validation métier et du parseur HTTP doivent rester compatibles. Un champ long ne doit jamais être tronqué silencieusement. Les marges de transport élargies doivent rester réservées aux opérations documentaires autorisées, sans relever les limites générales de toutes les API.

**Why:** Des essais du moteur de rendu seul ont masqué des refus du vrai formulaire par d’autres limites. Des blocs PDF insécables pouvaient aussi produire un fichier apparemment réussi dont le corps long avait disparu.

**How to apply:** Lors d’un changement documentaire, exercer de vraies requêtes HTTP de taille normale, longue et excessive ; vérifier les erreurs JSON compréhensibles, l’absence de troncature du brouillon et la présence des derniers paragraphes dans le PDF multipage. Ne pas conclure à partir de la seule existence d’un fichier exporté.
