# Mixage — centrer la console (fix layout #23)

## Résumé

- **Impact** — Dans la vue Mixage, le bloc 8 tranches + master est centré horizontalement au lieu d'être collé à gauche ; le grand vide noir à droite sur écran large devient des marges symétriques.
- **Modèle de données** — Aucun.
- **Scripts** — Aucun.
- **⚠ Sécurité** — Aucun (changement purement CSS, renderer).
- **Librairies** — Aucun.
- **Changements majeurs** — Aucun. Changement strictement additif (un wrapper), un seul fichier.

## Problème

`MixerView` aligne les tranches à gauche via un flex racine. Sur ~1920 px, les
8 tranches (96 px) + master (176 px) ≈ 944 px occupent moins de la moitié de
l'écran et laissent ~60 % de vide à droite — impression d'inachevé (issue #23).

Parti-pris retenu (brainstorming) : **A — centrer le bloc**. C'est le geste
idiomatique d'un mixeur (console fixe centrée, tranches non déformées), à risque
quasi nul. Écartés : B (élargir les tranches → dénature la console), C (panneau
enrichi à droite → ouvre une question de contenu et recoupe le metering de #22).

## Conception

Un seul fichier : `src/renderer/arrangement/MixerView.tsx`, le conteneur racine.

On ne peut **pas** se contenter d'ajouter `justify-center` sur le flex actuel :
sous Chromium, un flex item centré plus large que son conteneur `overflow-auto`
voit son **début rogné et inatteignable au scroll** (fenêtre étroite → premières
tranches perdues). Le fix doit préserver le scroll.

Solution : conteneur de scroll **bloc** + console à largeur intrinsèque centrée
par marges auto.

```tsx
// avant
<div className="h-full flex overflow-auto bg-deep"> {strips} <MasterStrip/> </div>

// après
<div className="h-full overflow-auto bg-deep">
  <div className="h-full flex w-max mx-auto"> {strips} <MasterStrip/> </div>
</div>
```

- Fenêtre large → `mx-auto` centre la console (marges symétriques) — objectif #23.
- Fenêtre étroite → marges à 0, le bloc déborde et scrolle **depuis la gauche**,
  sans rien rogner (le bloc dans un conteneur de scroll bloc n'a pas le bug du
  flex item centré).
- Aucune tranche déformée ; comportement par ailleurs inchangé.

## Tests

- **Vitest** (`MixerView.test.tsx`) : le rendu contient un wrapper interne portant
  les classes de centrage (`w-max` + `mx-auto`) enveloppant les tranches et le
  master, et le conteneur racine garde `overflow-auto`.
- **Navigateur** (chrome-devtools, selon CLAUDE.md) :
  - large : la console est centrée (marge gauche ≈ marge droite, > 0).
  - étroit : le scroll horizontal atteint la 1ʳᵉ tranche (rien de rogné à gauche).

## Hors scope

VU-mètres reliés au signal réel (#22). Panneau master enrichi / metering général
(option C). Tout changement de dimension des tranches ou du master.
