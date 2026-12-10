# Bot Studio · v2.3 (Standard + Fonctionnalités Premium complètes)

Application web complète combinant le **Studio Bot Standard** (pour tous les membres) et les **Fonctionnalités Premium** déblocables lorsqu'un membre reçoit le Premium de la part du créateur.

## Structure du dossier

```text
bot-studio-v2.3/
├── index.html   # Interface complète (6 onglets : Studio, Outils Bot Premium, Avantages VIP, Membres, Créateur, Historique)
├── style.css    # Thèmes dynamiques (Sombre Studio, Prestige Gold, Cyber Néon) et mise en page responsive
├── app.js       # Logique complète (quotas Standard vs Illimité, modules VIP, annonces programmées, export JSON, cadeaux)
└── README.md    # Documentation de lancement
```

## Différences entre Standard et Premium dans l'appli

* **Compte Standard (sans Premium)** :
  - Configuration du bot (nom, préfixe, message de bienvenue, titre des tickets).
  - Création jusqu'à **5 commandes personnalisées**.
  - Simulateur de commandes et aperçu du panneau **Components V2** standard.
* **Compte Premium (offert par le Créateur)** :
  - **Commandes illimitées** + accès aux commandes VIP (`+giveaway`).
  - **Outils Bot Premium** : couleur personnalisée des conteneurs Components V2, activation des modules (**Auto-Modération IA**, **Logs détaillés**, **Giveaways**, **Tickets prioritaires VIP**), annonces programmées automatiques et **export JSON** du bot.
  - **Avantages VIP** : thèmes visuels (**Prestige Gold**, **Cyber Néon**), badge personnalisé et générateur de jeton VIP.
