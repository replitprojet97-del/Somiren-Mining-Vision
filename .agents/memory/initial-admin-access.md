---
name: Accès du compte administrateur initial
description: Choix explicite de conserver l’exception MFA du compte administrateur initial.
---

Conserver l’accès actuel du compte administrateur initial, sans lui étendre le MFA. Tester le MFA sur les comptes nominatifs. Son adresse de connexion peut être configurée via `ADMIN_LOGIN_EMAIL`, comme alias du compte interne; ne pas remplacer l’identifiant stocké sans migration explicite.

**Why:** L’utilisateur a choisi de conserver l’accès initial sans étendre le MFA. Garder son identifiant interne séparé de l’adresse de connexion configurable évite une modification de données ou un compte administrateur dupliqué.

**How to apply:** Ne pas changer son mot de passe, son accès historique ou son exception MFA lors des corrections de sécurité. Configurer `ADMIN_LOGIN_EMAIL` séparément pour chaque environnement; le mot de passe reste une variable secrète. Présenter l’exception MFA clairement, sans prétendre que tous les administrateurs utilisent le MFA.
