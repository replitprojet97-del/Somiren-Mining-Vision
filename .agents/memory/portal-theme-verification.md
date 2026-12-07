---
name: Thèmes des fenêtres en portail
description: Pourquoi les contrôles des fenêtres privées doivent garder leur thème et être vérifiés visuellement.
---

Les fenêtres rendues en portail doivent récupérer explicitement les variables du thème de leur espace, sans changer globalement le thème du site public.

**Why:** La transmission fonctionnait dans les tests, mais son bouton de confirmation pouvait être blanc sur blanc : la fenêtre sortait du conteneur portant les variables admin.

**How to apply:** Vérifier le fond, le texte et le focus des contrôles dans la fenêtre réellement ouverte, sur bureau et mobile. Un clic automatisé réussi ne prouve pas que le bouton est visible.
