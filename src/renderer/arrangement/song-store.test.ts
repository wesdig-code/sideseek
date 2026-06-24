import { describe, it, expect, beforeEach } from 'vitest';
import { useSongStore } from './song-store';
import { SongSchema, makeEmptySong } from '../../shared/song-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const reset = () => useSongStore.getState().reset();

describe('songStore', () => {
  beforeEach(reset);

  it('démarre sur un song valide à 32 mesures, sans clip', () => {
    const { song } = useSongStore.getState();
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });

  it('addClipsFromPattern pose un clip par voix à la mesure donnée', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 4);
    const { song } = useSongStore.getState();
    expect(song.lanes[0].clips).toHaveLength(1);
    expect(song.lanes[0].clips[0].startBar).toBe(4);
    expect(song.lanes[0].clips[0].steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(song.lead?.clips[0].startBar).toBe(4);
    expect(SongSchema.safeParse(song).success).toBe(true);
  });

  it('addClipsFromPattern snappe un atBar fractionnaire à la mesure entière', () => {
    // Le playhead est désormais une position sous-mesure (float) ; l'insertion doit rester
    // sur une frontière de mesure (startBar entier), sinon Zod rejette le clip (#19).
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 2.5);
    const { song } = useSongStore.getState();
    expect(song.lanes[0].clips[0].startBar).toBe(2);
    expect(SongSchema.safeParse(song).success).toBe(true);
  });

  it('appendLoopFromPattern pose la boucle à la mesure 0 sur un song vide + sélectionne le kick (#25)', () => {
    useSongStore.getState().appendLoopFromPattern(INITIAL_PATTERN);
    const st = useSongStore.getState();
    expect(st.song.lanes[0].clips).toHaveLength(1);
    expect(st.song.lanes[0].clips[0].startBar).toBe(0);
    expect(st.song.lead?.clips[0].startBar).toBe(0);
    expect(st.selectedClip).toEqual({ lane: 0, index: 0 });
    expect(st.lastAppend?.bar).toBe(0);
    expect(SongSchema.safeParse(st.song).success).toBe(true);
  });

  it('appendLoopFromPattern reporte le legato du pattern sur le lead du song (#34)', () => {
    const legatoPattern = { ...INITIAL_PATTERN, lead: { ...INITIAL_PATTERN.lead!, legato: true } };
    useSongStore.getState().appendLoopFromPattern(legatoPattern);
    expect(useSongStore.getState().song.lead?.legato).toBe(true);
  });

  it('addClipsFromPattern reporte le legato du pattern sur le lead du song (#34)', () => {
    const legatoPattern = { ...INITIAL_PATTERN, lead: { ...INITIAL_PATTERN.lead!, legato: true } };
    useSongStore.getState().addClipsFromPattern(legatoPattern, 0);
    expect(useSongStore.getState().song.lead?.legato).toBe(true);
  });

  it('appendLoopFromPattern enchaîne les boucles à la suite (pas au playhead)', () => {
    const s = useSongStore.getState();
    s.setPlayheadBar(20); // le playhead a dérivé : il ne doit PAS influencer le placement
    s.appendLoopFromPattern(INITIAL_PATTERN); // bloc 1 → mesure 0 (1 mesure)
    s.appendLoopFromPattern(INITIAL_PATTERN); // bloc 2 → mesure 1 (à la suite)
    const st = useSongStore.getState();
    expect(st.song.lanes[0].clips.map((c) => c.startBar)).toEqual([0, 1]);
    expect(st.lastAppend?.seq).toBe(2);
    expect(SongSchema.safeParse(st.song).success).toBe(true);
  });

  it('appendLoopFromPattern part après le dernier clip de N’IMPORTE quelle lane', () => {
    const s = useSongStore.getState();
    s.addClipsFromPattern(INITIAL_PATTERN, 4); // un clip jusqu’à la mesure 5
    s.appendLoopFromPattern(INITIAL_PATTERN); // doit démarrer à la mesure 5
    expect(useSongStore.getState().song.lanes[0].clips.map((c) => c.startBar)).toEqual([4, 5]);
  });

  it('appendLoopFromPattern étend lengthBars si le bloc dépasse, sans casser Zod', () => {
    const s = useSongStore.getState();
    s.addClipsFromPattern(INITIAL_PATTERN, 31); // clip 31→32 (limite du song par défaut)
    s.appendLoopFromPattern(INITIAL_PATTERN); // bloc à 32 → besoin de 33 mesures
    const st = useSongStore.getState();
    expect(st.song.lengthBars).toBe(33);
    expect(st.song.lanes[0].clips.at(-1)?.startBar).toBe(32);
    expect(SongSchema.safeParse(st.song).success).toBe(true);
  });

  it('appendLoopFromPattern est un no-op quand le morceau est plein (cap 64)', () => {
    const full = makeEmptySong(64);
    useSongStore.getState().loadSong(full);
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 63); // dernier clip 63→64
    useSongStore.getState().appendLoopFromPattern(INITIAL_PATTERN); // 64+1 > 64 → rien
    const st = useSongStore.getState();
    expect(st.song.lanes[0].clips).toHaveLength(1);
    expect(st.lastAppend).toBeNull();
  });

  it('resizeClip étend par la droite : le motif se répète en boucle (#33)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // kick clip 1 mesure (16 pas) à la mesure 0
    st.resizeClip(0, 0, 0, 2); // bord droit → 2 mesures
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.lengthBars).toBe(2);
    expect(clip.steps).toHaveLength(32);
    expect(clip.steps.slice(0, 16)).toEqual(INITIAL_PATTERN.tracks[0].steps); // contenu d'origine conservé
    expect(clip.steps.slice(16)).toEqual(INITIAL_PATTERN.tracks[0].steps); // motif répété sur la mesure ajoutée
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });

  it('resizeClip par la gauche : motif répété, région d’origine ancrée (#33)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 2); // clip à la mesure 2
    st.resizeClip(0, 0, 1, 2); // bord gauche tiré à la mesure 1 (le bord droit reste à 4)
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.startBar).toBe(1);
    expect(clip.lengthBars).toBe(2);
    // la 2e moitié (mesure 2) garde le contenu d'origine (ancré en absolu) ;
    // la mesure ajoutée en tête (mesure 1) répète le motif.
    expect(clip.steps.slice(16)).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(clip.steps.slice(0, 16)).toEqual(INITIAL_PATTERN.tracks[0].steps);
  });

  it('resizeClip agrandit en longueur non-multiple : répétition tronquée proprement (#33)', () => {
    const st = useSongStore.getState();
    st.resizeClip(0, 0, 0, 2); // pas de clip → no-op, on en crée un d'abord
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // kick 1 mesure
    st.resizeClip(0, 0, 0, 2); // d'abord 2 mesures (motif × 2)
    st.resizeClip(0, 0, 0, 3); // puis 3 mesures depuis un clip 2-mesures (16+16) → 48 pas
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps).toHaveLength(48);
    // origine = 2 mesures [kick, kick] ; la 3e mesure répète la 1re moitié du motif d'origine.
    expect(clip.steps.slice(32)).toEqual(clip.steps.slice(0, 16));
  });

  it('resizeClip répète aussi les notes du lead (#33)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0);
    st.resizeClip('lead', 0, 0, 2);
    const clip = useSongStore.getState().song.lead!.clips[0];
    expect(clip.notes).toHaveLength(32);
    expect(clip.notes.slice(16)).toEqual(clip.notes.slice(0, 16)); // motif de notes répété
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });

  it('resizeClip rétrécir tronque sans répéter (inchangé)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0);
    st.resizeClip(0, 0, 0, 2); // 2 mesures (motif × 2)
    st.resizeClip(0, 0, 0, 1); // rétréci à 1 mesure → tronque
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps).toHaveLength(16);
    expect(clip.steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
  });

  it('resizeClip refuse < 1 mesure et le chevauchement', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // clip A : mesure 0, 1 mesure
    st.addClipsFromPattern(INITIAL_PATTERN, 2); // clip B : mesure 2 (2e clip de la lane kick)
    st.resizeClip(0, 0, 0, 3); // A étendu à 3 mesures → chevaucherait B (mesure 2) → no-op
    expect(useSongStore.getState().song.lanes[0].clips[0].lengthBars).toBe(1);
    st.resizeClip(0, 0, 0, 0); // longueur 0 → clampée à 1, donc no-op effectif (déjà 1 mesure)
    expect(useSongStore.getState().song.lanes[0].clips[0].lengthBars).toBe(1);
  });

  it('moveClip déplace en snappant à la mesure et clampant aux limites', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().moveClip(0, 0, 10);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(10);
    useSongStore.getState().moveClip(0, 0, 999);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(31); // 32 - 1
  });

  it('moveClip refuse un chevauchement (no-op)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // clip kick à 0 (len 1)
    st.duplicateClip(0, 0); // copie posée à 1 (startBar+len)
    const before = useSongStore.getState().song.lanes[0].clips[1].startBar;
    useSongStore.getState().moveClip(0, 1, 0); // ramener sur 0 → chevauche l'original
    expect(useSongStore.getState().song.lanes[0].clips[1].startBar).toBe(before);
  });

  it('deleteClip retire le clip ciblé', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().deleteClip(0, 0);
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
  });

  it('toggleMute inverse muted sur la lane ciblée', () => {
    useSongStore.getState().toggleMute(1);
    expect(useSongStore.getState().song.lanes[1].muted).toBe(true);
  });

  it('duplicateClip est un no-op si aucune place libre après le clip', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0);           // clip kick len 1 à la mesure 0
    st.moveClip(0, 0, 31);                                 // pousse le clip kick à la dernière mesure (song 32 mesures)
    const before = useSongStore.getState().song.lanes[0].clips.length;
    useSongStore.getState().duplicateClip(0, 0);
    expect(useSongStore.getState().song.lanes[0].clips.length).toBe(before); // aucune place après → no-op
  });

  it('setLevel clampe la valeur dans [0,1]', () => {
    useSongStore.getState().setLevel(0, 2);
    expect(useSongStore.getState().song.lanes[0].level).toBe(1);
    useSongStore.getState().setLevel(0, -1);
    expect(useSongStore.getState().song.lanes[0].level).toBe(0);
  });

  it("toggleMute('lead') bascule le mute du lead", () => {
    expect(useSongStore.getState().song.lead?.muted).toBe(false);
    useSongStore.getState().toggleMute('lead');
    expect(useSongStore.getState().song.lead?.muted).toBe(true);
  });

  it('seek déplace le playhead visuel et publie une requête de seek incrémentale (#30/#31)', () => {
    const s = useSongStore.getState();
    expect(s.seekRequest).toBeNull();
    s.seek(4);
    let st = useSongStore.getState();
    expect(st.playheadBar).toBe(4);
    expect(st.seekRequest).toMatchObject({ bar: 4, seq: 1 });
    s.seek(0); // retour au début (#30)
    st = useSongStore.getState();
    expect(st.playheadBar).toBe(0);
    expect(st.seekRequest).toMatchObject({ bar: 0, seq: 2 });
  });

  it('seek clampe la mesure dans [0, lengthBars] (#31)', () => {
    const s = useSongStore.getState();
    s.seek(-5);
    expect(useSongStore.getState().playheadBar).toBe(0);
    s.seek(999);
    expect(useSongStore.getState().playheadBar).toBe(useSongStore.getState().song.lengthBars);
  });

  it('reset efface la requête de seek', () => {
    useSongStore.getState().seek(4);
    useSongStore.getState().reset();
    expect(useSongStore.getState().seekRequest).toBeNull();
  });
});

describe('drawClip (crayon)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('dessine un clip vide sur une lane drum', () => {
    useSongStore.getState().drawClip(0, 2, 2);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.startBar).toBe(2);
    expect(clip.lengthBars).toBe(2);
    expect(clip.steps.every((s) => s === false)).toBe(true);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('dessine un clip pad (accord) sur une lane aux', () => {
    useSongStore.getState().drawClip({ aux: 1 }, 0, 4);
    const clip = useSongStore.getState().song.aux[1].clips[0] as { chord: string[]; lengthBars: number };
    expect(clip.lengthBars).toBe(4);
    expect(clip.chord).toEqual(['C3', 'D#3', 'G3']);
  });
  it('refuse le chevauchement', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.drawClip(0, 1, 2); // chevauche → no-op
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
});

describe('splitClip (ciseaux)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('coupe un clip drum de 2 mesures à la mesure 1 → deux clips de 1 mesure', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.splitClip(0, 0, 1);
    const clips = useSongStore.getState().song.lanes[0].clips;
    expect(clips).toHaveLength(2);
    expect(clips.map((c) => [c.startBar, c.lengthBars])).toEqual([[0, 1], [1, 1]]);
    expect(clips[0].steps).toHaveLength(16);
    expect(clips[1].steps).toHaveLength(16);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('no-op si la coupe n\'est pas strictement à l\'intérieur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.splitClip(0, 0, 0);
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
  it('coupe un clip pad : accord dupliqué dans les deux moitiés', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 1 }, 0, 2);
    s.splitClip({ aux: 1 }, 0, 1);
    const clips = useSongStore.getState().song.aux[1].clips as { chord: string[] }[];
    expect(clips).toHaveLength(2);
    expect(clips[0].chord).toEqual(['C3', 'D#3', 'G3']);
    expect(clips[1].chord).toEqual(['C3', 'D#3', 'G3']);
  });
});

describe('éditeur de clip (open/close)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('openClipEditor pose editingClip (et sélectionne le clip)', () => {
    useSongStore.getState().openClipEditor(0, 0);
    expect(useSongStore.getState().editingClip).toEqual({ lane: 0, index: 0 });
    expect(useSongStore.getState().selectedClip).toEqual({ lane: 0, index: 0 });
  });
  it('closeClipEditor remet à null', () => {
    const s = useSongStore.getState();
    s.openClipEditor(0, 0);
    s.closeClipEditor();
    expect(useSongStore.getState().editingClip).toBeNull();
  });
  it('deleteClip ferme l\'éditeur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    s.deleteClip(0, 0);
    expect(useSongStore.getState().editingClip).toBeNull();
  });
  it('splitClip ferme l\'éditeur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.openClipEditor(0, 0);
    s.splitClip(0, 0, 1);
    expect(useSongStore.getState().editingClip).toBeNull();
  });
});

describe('édition du contenu de clip', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('setClipStep toggle le bon pas du bon clip drum, song reste valide', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1); // clip drum vide (16 pas)
    s.setClipStep(0, 0, 4, true);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps[4]).toBe(true);
    expect(clip.steps[3]).toBe(false);
    expect(clip.steps).toHaveLength(16);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('setClipNote ajoute puis retire une note dans le lead', () => {
    const s = useSongStore.getState();
    s.drawClip('lead', 0, 1);
    s.setClipNote('lead', 0, 0, 'C4', true);
    expect(useSongStore.getState().song.lead!.clips[0].notes[0]).toContain('C4');
    s.setClipNote('lead', 0, 0, 'C4', false);
    expect(useSongStore.getState().song.lead!.clips[0].notes[0]).not.toContain('C4');
  });
  it('setClipChord remplace l\'accord d\'un clip pad', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 1 }, 0, 1);
    s.setClipChord({ aux: 1 }, 0, ['A3', 'C4', 'E4']);
    const clip = useSongStore.getState().song.aux[1].clips[0] as { chord: string[] };
    expect(clip.chord).toEqual(['A3', 'C4', 'E4']);
  });
  it('setClipFxKind change le type d\'un clip fx', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 2 }, 0, 2);
    s.setClipFxKind({ aux: 2 }, 0, 'impact');
    const clip = useSongStore.getState().song.aux[2].clips[0] as { fxKind: string };
    expect(clip.fxKind).toBe('impact');
  });
});

describe('mixage (SP4a)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('setBpm clampe 60-250', () => {
    useSongStore.getState().setBpm(300);
    expect(useSongStore.getState().song.bpm).toBe(250);
    useSongStore.getState().setBpm(10);
    expect(useSongStore.getState().song.bpm).toBe(60);
  });
  it('setLaneSend règle le send d\'une lane drum', () => {
    useSongStore.getState().setLaneSend(0, 'reverb', 0.7);
    expect(useSongStore.getState().song.lanes[0].sends.reverb).toBeCloseTo(0.7);
  });
  it('setLaneSend règle le send d\'une lane aux', () => {
    useSongStore.getState().setLaneSend({ aux: 0 }, 'delay', 0.3);
    expect(useSongStore.getState().song.aux[0].sends.delay).toBeCloseTo(0.3);
  });
  it('patchMaster / patchReverbBus / patchDelayBus fusionnent, song reste valide', () => {
    const s = useSongStore.getState();
    s.patchMaster({ level: 0.5, sidechainAmount: 0.9 });
    s.patchReverbBus({ mix: 0.4 });
    s.patchDelayBus({ feedback: 0.6 });
    const m = useSongStore.getState().song.master;
    expect(m.level).toBeCloseTo(0.5);
    expect(m.sidechainAmount).toBeCloseTo(0.9);
    expect(m.reverbBus.mix).toBeCloseTo(0.4);
    expect(m.delayBus.feedback).toBeCloseTo(0.6);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
});

describe('clips des lanes aux', () => {
  beforeEach(reset);

  it('addDefaultClip pose un clip valide sur une lane aux (rumble)', () => {
    useSongStore.getState().addDefaultClip({ aux: 0 }, 0);
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('addDefaultClip refuse le chevauchement', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.addDefaultClip({ aux: 0 }, 0); // même mesure → no-op
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('addDefaultClip pose un clip drum vide (1 mesure) sur une lane drum (#32)', () => {
    useSongStore.getState().addDefaultClip(0, 3);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip).toMatchObject({ startBar: 3, lengthBars: 1 });
    expect(clip.steps).toHaveLength(16);
    expect(clip.steps.every((v) => v === false)).toBe(true);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('addDefaultClip pose un clip lead vide sur la lane lead (#32)', () => {
    useSongStore.getState().addDefaultClip('lead', 2);
    const clip = useSongStore.getState().song.lead!.clips[0];
    expect(clip).toMatchObject({ startBar: 2, lengthBars: 1 });
    expect(clip.notes).toHaveLength(16);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('addDefaultClip refuse le chevauchement sur une lane drum (#32)', () => {
    const s = useSongStore.getState();
    s.addDefaultClip(0, 1);
    s.addDefaultClip(0, 1); // même mesure → no-op
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
  it('moveClip déplace un clip aux avec snap mesure', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.moveClip({ aux: 0 }, 0, 4);
    expect(useSongStore.getState().song.aux[0].clips[0].startBar).toBe(4);
  });
  it('toggleMute coupe une lane aux', () => {
    useSongStore.getState().toggleMute({ aux: 1 });
    expect(useSongStore.getState().song.aux[1].muted).toBe(true);
  });
  it('deleteClip retire un clip aux', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 2 }, 0);
    s.deleteClip({ aux: 2 }, 0);
    expect(useSongStore.getState().song.aux[2].clips).toHaveLength(0);
  });
});

describe('setMute / setSolo (idempotents, pour le tuteur)', () => {
  beforeEach(() => useSongStore.getState().reset());

  it('setMute fixe muted sans toggler', () => {
    useSongStore.getState().setMute(1, true);
    expect(useSongStore.getState().song.lanes[1].muted).toBe(true);
    useSongStore.getState().setMute(1, true); // idempotent
    expect(useSongStore.getState().song.lanes[1].muted).toBe(true);
    useSongStore.getState().setMute(1, false);
    expect(useSongStore.getState().song.lanes[1].muted).toBe(false);
  });

  it('setMute gère lead et aux', () => {
    useSongStore.getState().setMute('lead', true);
    expect(useSongStore.getState().song.lead?.muted).toBe(true);
    useSongStore.getState().setMute({ aux: 0 }, true);
    expect(useSongStore.getState().song.aux[0].muted).toBe(true);
  });

  it("setSolo fixe soloed à l'index attendu (drums 0-3, lead 4, aux 5-7)", () => {
    useSongStore.getState().setSolo(2, true);
    expect(useSongStore.getState().soloed[2]).toBe(true);
    useSongStore.getState().setSolo('lead', true);
    expect(useSongStore.getState().soloed[4]).toBe(true);
    useSongStore.getState().setSolo({ aux: 2 }, true);
    expect(useSongStore.getState().soloed[7]).toBe(true);
    useSongStore.getState().setSolo(2, false);
    expect(useSongStore.getState().soloed[2]).toBe(false);
  });
});

describe('édition de vélocité', () => {
  beforeEach(() => useSongStore.getState().reset());

  it('setClipVelocity écrit la vélocité clampée du step ciblé (drum)', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1); // clip kick 1 mesure → 16 steps, vélocités à 0.8
    s.setClipVelocity(0, 0, 3, 0.42);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.velocities[3]).toBeCloseTo(0.42);
    expect(clip.velocities[0]).toBeCloseTo(0.8); // les autres inchangés
  });

  it('setClipVelocity clampe hors [0,1] et reste un song Zod-valide', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.setClipVelocity(0, 0, 0, 5);
    s.setClipVelocity(0, 0, 1, -2);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.velocities[0]).toBe(1);
    expect(clip.velocities[1]).toBe(0);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });

  it('setClipVelocity est un no-op sur un clip sans velocities (fx) et hors bornes', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 2 }, 0, 2); // fx : pas de velocities
    expect(() => s.setClipVelocity({ aux: 2 }, 0, 0, 0.5)).not.toThrow();
    s.drawClip(0, 0, 1);
    s.setClipVelocity(0, 0, 99, 0.5); // step hors bornes
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
});

describe('clearClip + fillClipEveryN', () => {
  beforeEach(() => useSongStore.getState().reset());

  it("clearClip éteint tous les steps d'un clip drum (vélocités conservées)", () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.setClipStep(0, 0, 0, true);
    s.setClipStep(0, 0, 4, true);
    s.clearClip(0, 0);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps.every((x) => x === false)).toBe(true);
    expect(clip.velocities).toHaveLength(16);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });

  it("clearClip vide les notes d'un clip lead", () => {
    const s = useSongStore.getState();
    s.drawClip('lead', 0, 1);
    s.setClipNote('lead', 0, 0, 'C3', true);
    s.clearClip('lead', 0);
    const clip = useSongStore.getState().song.lead!.clips[0];
    expect(clip.notes.every((cell) => cell.length === 0)).toBe(true);
  });

  it('fillClipEveryN active 1 step sur 4 (kick four-on-the-floor)', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.fillClipEveryN(0, 0, 4);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps.map((on, i) => (on ? i : -1)).filter((i) => i >= 0)).toEqual([0, 4, 8, 12]);
  });

  it("fillClipEveryN est un no-op sur un clip lead", () => {
    const s = useSongStore.getState();
    s.drawClip('lead', 0, 1);
    expect(() => s.fillClipEveryN('lead', 0, 4)).not.toThrow();
    expect(useSongStore.getState().song.lead!.clips[0].notes.every((c) => c.length === 0)).toBe(true);
  });
});

describe('copyClip / pasteClip (presse-papier)', () => {
  beforeEach(() => useSongStore.getState().reset());

  it('copyClip puis pasteClip recopie steps+velocities sur un clip drum de même longueur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);   // source : kick mesure 0
    s.drawClip(1, 0, 1);   // cible  : clap mesure 0 (autre lane)
    s.setClipStep(0, 0, 2, true);
    s.setClipVelocity(0, 0, 2, 0.33);
    s.copyClip(0, 0);
    s.pasteClip(1, 0);
    const target = useSongStore.getState().song.lanes[1].clips[0];
    expect(target.steps[2]).toBe(true);
    expect(target.velocities[2]).toBeCloseTo(0.33);
  });

  it('pasteClip refuse un coller cross-type (steps → lead)', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);   // source steps
    s.drawClip('lead', 0, 1);
    s.copyClip(0, 0);
    s.pasteClip('lead', 0); // incompatible → no-op
    expect(useSongStore.getState().song.lead!.clips[0].notes.every((c) => c.length === 0)).toBe(true);
  });

  it('pasteClip refuse un coller de longueur différente', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);   // 16 steps
    s.drawClip(1, 0, 2);   // 32 steps
    s.setClipStep(0, 0, 0, true);
    s.copyClip(0, 0);
    s.pasteClip(1, 0);     // longueurs ≠ → no-op
    expect(useSongStore.getState().song.lanes[1].clips[0].steps.every((x) => x === false)).toBe(true);
  });

  it('pasteClip est un no-op quand le presse-papier est vide', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    expect(() => s.pasteClip(0, 0)).not.toThrow();
    expect(useSongStore.getState().clipClipboard).toBeNull();
  });

  it('reset vide le presse-papier', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.copyClip(0, 0);
    s.reset();
    expect(useSongStore.getState().clipClipboard).toBeNull();
  });
});
