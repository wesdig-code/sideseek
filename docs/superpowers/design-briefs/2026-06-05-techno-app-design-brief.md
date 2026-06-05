# Design brief — App d'apprentissage musique électronique

> **Comment utiliser ce fichier :** copie-colle l'intégralité de ce document dans un nouveau chat Claude (claude.ai). Demande-lui de produire un **Artifact React + Tailwind** par écran. Itère écran par écran.

---

## Le produit en 30 secondes

App **desktop (Electron)** qui aide un débutant à apprendre la production de musique électronique (techno, hardcore, psy, trance, drum'n'bass). L'app combine :

1. **Un chat tuteur IA** — spécialisé prod électronique, qui répond aux questions, donne des exercices, et peut charger des patterns/presets directement dans la sandbox via tool use.
2. **Une sandbox** — petit step sequencer 4 pistes × 16 ou 32 pas, avec synthés, FX (reverb/delay/filtre/sidechain) et BPM/swing.
3. **Une bibliothèque de presets** organisée par sous-genre (17 sous-genres au total : hard techno, schranz, frenchcore, forest, trance, drum'n'bass, etc.).

L'utilisateur a un DAW (FL Studio) à côté. L'app ne remplace pas le DAW — c'est un terrain d'expérimentation et un tuteur.

**Audience :** producteur débutant, plutôt geek, 30 ans, à l'aise avec le clavier.

---

## Direction visuelle

- **Thème sombre** obligatoire (on bidouille la nuit dans les casques).
- **Esthétique club / industrielle / underground rave** : pas de glassmorphism mou, pas de pastel. Pense Resident Advisor, Bleep, Bandcamp dark mode, plugin VST modulaire.
- **Accents néon** parcimonieux (un seul vrai accent : vert acide ou rose magenta — pas les deux).
- **Typographie** : sans-serif moderne et un peu technique (Inter, IBM Plex Sans, ou JetBrains Mono pour les valeurs numériques/knobs).
- **Knobs et faders** : visuellement crédibles (cercles avec indicator, faders verticaux fins). Pas de sliders HTML par défaut.
- **Grille step sequencer** : cases carrées, séparation visuelle nette tous les 4 pas (subdivision), couleur d'accent quand active.
- **Pas d'emoji décoratif** dans l'UI finale (ok dans le brief).

### Palette suggérée (à adapter)

```
--bg-deep:     #0a0a0f   (fond principal)
--bg-surface:  #14141d   (panneaux)
--bg-elevated: #1d1d2a   (cards, knobs)
--border:      #2a2a3a
--text-primary:#e8e8f0
--text-muted:  #8a8a9a
--accent:      #00ff9d   (vert acide — actif, hover, indicateurs)
--accent-alt:  #ff2e6e   (rose — alertes, sidechain ping, kick)
--danger:      #ff5252
```

---

## Layout général (écran principal)

Trois colonnes en desktop :

```
┌──────────────────────────────────────────────────────────────────────┐
│  TopBar : logo · titre projet · BPM display · Play/Stop · CPU meter  │
├──────────────┬─────────────────────────────────────┬─────────────────┤
│              │                                      │                 │
│  PresetBrowser│            Sandbox                   │   ChatTutor     │
│              │   (step grid + track panels + FX)    │                 │
│  (drawer     │                                      │  (chat thread + │
│   filtrable) │                                      │   input)        │
│              │                                      │                 │
│   ~280px     │           flex-1                     │     ~400px      │
└──────────────┴─────────────────────────────────────┴─────────────────┘
```

PresetBrowser et ChatTutor peuvent être collapsés (icône en topbar).

---

## Écrans à mocker

Produis **un Artifact React + Tailwind par écran**. TypeScript optionnel mais bienvenu. Pas besoin de logique fonctionnelle — c'est du visuel pur (les boutons ne font rien, juste hover states corrects).

### Écran 1 — Layout principal (vue d'ensemble)

Tout d'un coup : PresetBrowser à gauche, Sandbox au centre, ChatTutor à droite. Topbar en haut. Remplis avec du contenu réaliste (pas de lorem ipsum) :

- **Sandbox** : pattern hard techno chargé (kick sur tous les temps, clap sur 2 et 4, hat 16th, bass acid pattern). BPM 150. Sidechain à 70%.
- **ChatTutor** : 3-4 messages — user demande un kick plus punchy, tuteur explique + propose une card "▶ Charger ce kick frenchcore (148 BPM)".
- **PresetBrowser** : filtre actif sur "Hard techno", 4-5 presets visibles (kit industrial, bass distorted stab, lead hoover, pattern banger 150bpm).

### Écran 2 — Sandbox en détail

Zoom sur la zone centrale. Compose ainsi :

- **Transport en haut** : Play/Stop (gros), BPM en grand chiffre éditable, swing slider, dropdown numSteps (16 / 32), sub-genre tag cliquable.
- **Grille step sequencer** : 4 lignes (Kick, Clap, Hat, Bass), 16 cases par ligne (ou 32 en mode DnB). Sépare visuellement par groupes de 4. Cases actives en accent. Hover state visible.
- **Panneau par piste** sous la grille : nom de la piste, mini-preset selector, 3-4 knobs (params synthé selon piste : pour kick = tune/decay/punch ; pour bass = filter/resonance/glide), 2 sliders verticaux (send reverb, send delay), un knob de volume.
- **Master rack en bas** : knob sidechain amount (avec petit indicateur visuel du ducking en rythme), knob global reverb size, knob global delay time + feedback.

Ce mock doit faire **rêver visuellement** — c'est le cœur de l'app.

### Écran 3 — ChatTutor en détail

Zoom sur la colonne de droite. Élements :

- **Header** : avatar tuteur (forme abstraite, pas un visage), nom genre "Mentor", indicateur provider actif (badge "Ollama" ou "Claude").
- **Thread de messages** : 6-8 messages alternés. Inclus :
  - Un message user texte simple
  - Une réponse tuteur avec un paragraphe d'explication
  - Une **card "Pattern" cliquable** dans une réponse tuteur (titre du pattern, sub-genre, BPM, petit preview de grille 16 pas, bouton "▶ Charger")
  - Une **card "Preset"** (kit, bass, lead) avec petit visualizer
  - Un message d'erreur (ex. "Ollama injoignable, réessayer")
- **Zone input** en bas : textarea expandable, bouton envoi, indicateur "Le tuteur voit ton pattern courant" (état couplage sandbox).

### Écran 4 — PresetBrowser en détail

Zoom sur la colonne de gauche. Éléments :

- **Header** : titre "Presets", bouton "+ Importer".
- **Filtres** : tabs ou pills par famille (Techno / Hardcore / Psy / Trance / DnB), puis filtres secondaires par catégorie (Kit / Bass / Lead / Pattern).
- **Liste de cards** : chaque card a un mini-visualizer (waveform schématique ou grille pour pattern), nom, sub-genre, BPM, source ("Shipped" ou "User"). Hover montre boutons "Charger" et "Détail".
- **Footer** : count "12 presets · 3 sources user".

### Écran 5 — Settings (provider LLM)

Modal ou page dédiée. Éléments :

- **Section Provider** : 3 cards radio-button verticales (Anthropic, Ollama, OpenAI) avec icône, nom, statut (✓ détecté / clé manquante / non installé).
- **Section Anthropic** : input clé API masqué, bouton "Tester la connexion".
- **Section Ollama** : URL serveur (default `http://localhost:11434`), dropdown du modèle (liste les modèles installés), bouton "Rafraîchir la liste".
- **Section avancée** (collapsable) : température, max tokens, cache prompt on/off.

### Écran 6 — Onboarding premier lancement (si Ollama non détecté + pas de clé)

Étape unique, claire :

- Titre "Configurons ton tuteur"
- Deux options en cards :
  - **Option A** : "J'ai une clé Claude API" → input clé + valider
  - **Option B** : "Installer Ollama (gratuit, local)" → lien doc + bouton "J'ai installé"
- Footer skip "Continuer sans tuteur (mode sandbox seul)"

---

## Détails comportementaux à montrer visuellement

- **Hover states** sur tous les éléments interactifs (cases de grille, knobs, cards de preset, boutons).
- **État actif** clair sur la case du step en cours de lecture (un sweep visible).
- **Loading skeleton** pour la liste de presets et les messages en streaming.
- **Card "Pattern" dans le chat** doit avoir un état "déjà chargé" différent (cocher / griser / marquer "actif").

---

## Format de livraison souhaité

Pour chaque écran, un **Artifact React unique** :

- Composants en un seul fichier (pas besoin de découper, c'est un mockup).
- React + TypeScript + Tailwind.
- Pas de logique : juste du JSX statique avec valeurs réalistes hardcodées.
- Inclure les hover states via classes Tailwind.
- Indiquer en commentaire en haut quel écran c'est et de quel mockup il dépend.

Itère en commençant par l'écran 1 (vue d'ensemble) — c'est lui qui pose le ton. Une fois validé visuellement, passe aux détails (2, 3, 4) puis aux secondaires (5, 6).

---

## Ce qu'il NE faut PAS faire

- Pas de stack autre que React + Tailwind.
- Pas de glassmorphism, neumorphism, ou effets "Apple/2020".
- Pas de palette pastel ou Material Design générique.
- Pas de "lorem ipsum" — utilise du contenu techno réaliste.
- Pas de logique applicative (pas de useState pour faire vivre les knobs — c'est du visuel).
- Pas d'utilisation de bibliothèques de composants tierces (shadcn, MUI, etc.) — du Tailwind brut.
