import { describe, it, expect, beforeEach } from 'vitest';
import { usePatternStore } from './pattern-store';
import { PatternSchema, TrackSchema } from '../../shared/schema';
import type { VoiceSound } from '../../shared/preset-schema';
import { INITIAL_PATTERN } from './initial-pattern';

const reset = () => usePatternStore.getState().reset();

describe('patternStore', () => {
  beforeEach(reset);

  it('démarre sur un pattern valide', () => {
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });
  it('toggleStep inverse une cellule', () => {
    const before = usePatternStore.getState().pattern.tracks[0].steps[1];
    usePatternStore.getState().toggleStep(0, 1);
    expect(usePatternStore.getState().pattern.tracks[0].steps[1]).toBe(!before);
  });
  it('toggleMute inverse muted sur la piste ciblée uniquement', () => {
    expect(usePatternStore.getState().pattern.tracks[1].muted).toBe(false);
    usePatternStore.getState().toggleMute(1);
    expect(usePatternStore.getState().pattern.tracks[1].muted).toBe(true);
    expect(usePatternStore.getState().pattern.tracks[0].muted).toBe(false);
    usePatternStore.getState().toggleMute(1);
    expect(usePatternStore.getState().pattern.tracks[1].muted).toBe(false);
  });
  it('démarre sans aucune piste en solo', () => {
    expect(usePatternStore.getState().soloed).toEqual([false, false, false, false, false]);
  });
  it('toggleSolo inverse le solo de la piste ciblée uniquement', () => {
    usePatternStore.getState().toggleSolo(2);
    expect(usePatternStore.getState().soloed).toEqual([false, false, true, false, false]);
    usePatternStore.getState().toggleSolo(0);
    expect(usePatternStore.getState().soloed).toEqual([true, false, true, false, false]);
    usePatternStore.getState().toggleSolo(2);
    expect(usePatternStore.getState().soloed).toEqual([true, false, false, false, false]);
  });
  it('reset efface le solo', () => {
    usePatternStore.getState().toggleSolo(1);
    usePatternStore.getState().reset();
    expect(usePatternStore.getState().soloed).toEqual([false, false, false, false, false]);
  });
  it('loadPattern efface le solo', () => {
    usePatternStore.getState().toggleSolo(1);
    usePatternStore.getState().loadPattern(structuredClone(INITIAL_PATTERN));
    expect(usePatternStore.getState().soloed).toEqual([false, false, false, false, false]);
  });
  it('setBpm clampe dans [60,250]', () => {
    usePatternStore.getState().setBpm(999);
    expect(usePatternStore.getState().pattern.bpm).toBe(250);
    usePatternStore.getState().setBpm(10);
    expect(usePatternStore.getState().pattern.bpm).toBe(60);
  });
  it('setNumSteps 16->32 complète les arrays', () => {
    usePatternStore.getState().setNumSteps(32);
    const p = usePatternStore.getState().pattern;
    expect(p.numSteps).toBe(32);
    p.tracks.forEach((t) => {
      expect(t.steps).toHaveLength(32);
      expect(t.velocities).toHaveLength(32);
    });
    expect(PatternSchema.safeParse(p).success).toBe(true);
  });
  it('setNumSteps 32->16 tronque à droite', () => {
    usePatternStore.getState().setNumSteps(32);
    usePatternStore.getState().toggleStep(0, 20);
    usePatternStore.getState().setNumSteps(16);
    expect(usePatternStore.getState().pattern.tracks[0].steps).toHaveLength(16);
  });
  it('setSynthParam met à jour la valeur', () => {
    usePatternStore.getState().setSynthParam(0, 'drive', 0.9);
    expect(usePatternStore.getState().pattern.tracks[0].synthParams.drive).toBe(0.9);
  });
  it('setFilter applique un patch partiel', () => {
    usePatternStore.getState().setFilter(3, { cutoff: 500 });
    expect(usePatternStore.getState().pattern.tracks[3].filter.cutoff).toBe(500);
  });
  it('setSend règle reverb/delay', () => {
    usePatternStore.getState().setSend(1, 'reverb', 0.9);
    expect(usePatternStore.getState().pattern.tracks[1].sends.reverb).toBe(0.9);
  });
  it('setSidechain règle le master', () => {
    usePatternStore.getState().setSidechain(0.33);
    expect(usePatternStore.getState().pattern.master.sidechainAmount).toBe(0.33);
  });
  it('setCurrentStep ne modifie pas le pattern', () => {
    usePatternStore.getState().setCurrentStep(5);
    expect(usePatternStore.getState().currentStep).toBe(5);
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });

  it('loadPattern remplace le pattern et remet currentStep à 0', () => {
    usePatternStore.getState().setCurrentStep(7);
    const next = structuredClone(INITIAL_PATTERN);
    next.bpm = 174;
    next.numSteps = 32;
    next.tracks.forEach((t) => {
      t.steps = Array(32).fill(false);
      t.velocities = Array(32).fill(0.8);
    });
    next.lead = null; // ce test porte sur bpm/numSteps/currentStep, pas sur le lead
    usePatternStore.getState().loadPattern(next);
    const s = usePatternStore.getState();
    expect(s.pattern.bpm).toBe(174);
    expect(s.pattern.numSteps).toBe(32);
    expect(s.currentStep).toBe(0);
    expect(PatternSchema.safeParse(s.pattern).success).toBe(true);
  });

  it('applyVoiceSound met à jour le son et préserve steps/velocities', () => {
    const before = usePatternStore.getState().pattern.tracks[0];
    const steps = before.steps;
    const velocities = before.velocities;
    const sound: VoiceSound = {
      role: 'kick',
      synthParams: { tune: 0.1, decay: 0.2, punch: 0.3, drive: 0.4 },
      level: 0.55,
      filter: { type: 'hp', cutoff: 300, resonance: 0.7 },
      sends: { reverb: 0.6, delay: 0.3 },
    };
    usePatternStore.getState().applyVoiceSound('kick', sound);
    const after = usePatternStore.getState().pattern.tracks[0];
    expect(after.synthParams).toEqual(sound.synthParams);
    expect(after.level).toBe(0.55);
    expect(after.filter).toEqual(sound.filter);
    expect(after.sends).toEqual(sound.sends);
    // rythme préservé (mêmes références → non touché)
    expect(after.steps).toBe(steps);
    expect(after.velocities).toBe(velocities);
  });

  it('démarre sans preset sélectionné sur aucune piste', () => {
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: null, clap: null, hat: null, bass: null });
  });
  it('applyVoiceSound mémorise le preset sélectionné quand un id est fourni', () => {
    const sound: VoiceSound = {
      role: 'bass',
      synthParams: { cutoff: 0.9, reso: 0.8, glide: 0.1, env: 0.2 },
      level: 0.5,
      filter: { type: 'lp', cutoff: 800, resonance: 0.5 },
      sends: { reverb: 0, delay: 0 },
    };
    usePatternStore.getState().applyVoiceSound('bass', sound, 'trance-bass');
    expect(usePatternStore.getState().selectedPreset.bass).toBe('trance-bass');
    expect(usePatternStore.getState().selectedPreset.kick).toBeNull();
  });
  it('loadPattern efface la sélection de preset', () => {
    const sound: VoiceSound = {
      role: 'kick',
      synthParams: { tune: 0.1, decay: 0.2, punch: 0.3, drive: 0.4 },
      level: 0.5,
      filter: { type: 'lp', cutoff: 800, resonance: 0.5 },
      sends: { reverb: 0, delay: 0 },
    };
    usePatternStore.getState().applyVoiceSound('kick', sound, 'some-kit');
    usePatternStore.getState().loadPattern(structuredClone(INITIAL_PATTERN));
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: null, clap: null, hat: null, bass: null });
  });
  it('loadPattern applique la sélection de preset fournie', () => {
    const sel = { kick: 'tk', clap: 'tk', hat: 'tk', bass: 'tb' };
    usePatternStore.getState().loadPattern(structuredClone(INITIAL_PATTERN), sel);
    expect(usePatternStore.getState().selectedPreset).toEqual(sel);
  });
  it('reset efface la sélection de preset', () => {
    const sound: VoiceSound = {
      role: 'kick',
      synthParams: { tune: 0.1, decay: 0.2, punch: 0.3, drive: 0.4 },
      level: 0.5,
      filter: { type: 'lp', cutoff: 800, resonance: 0.5 },
      sends: { reverb: 0, delay: 0 },
    };
    usePatternStore.getState().applyVoiceSound('kick', sound, 'some-kit');
    usePatternStore.getState().reset();
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: null, clap: null, hat: null, bass: null });
  });
  it('applyVoiceSound cible la piste du bon rôle', () => {
    const sound: VoiceSound = {
      role: 'bass',
      synthParams: { cutoff: 0.9, reso: 0.8, glide: 0.1, env: 0.2 },
      level: 0.5,
      filter: { type: 'lp', cutoff: 800, resonance: 0.5 },
      sends: { reverb: 0, delay: 0 },
    };
    usePatternStore.getState().applyVoiceSound('bass', sound);
    const bass = usePatternStore.getState().pattern.tracks.find((t) => t.role === 'bass')!;
    expect(bass.synthParams.cutoff).toBe(0.9);
  });
});

describe('pattern-store — lead', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('soloed a 5 entrées après reset', () => {
    expect(usePatternStore.getState().soloed).toHaveLength(5);
  });

  it('setLeadNote initialise le lead et pose une note', () => {
    usePatternStore.getState().setLeadNote(0, 'C4', true);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead).not.toBeNull();
    expect(lead.notes[0]).toContain('C4');
  });

  it('setLeadNote ajoute un accord puis retire une note', () => {
    // Pas 1 : vide dans la mélodie de départ (les accords sont sur 0/4/8/12).
    const { setLeadNote } = usePatternStore.getState();
    setLeadNote(1, 'C4', true);
    setLeadNote(1, 'G4', true);
    expect(usePatternStore.getState().pattern.lead!.notes[1].slice().sort()).toEqual(['C4', 'G4']);
    setLeadNote(1, 'C4', false);
    expect(usePatternStore.getState().pattern.lead!.notes[1]).toEqual(['G4']);
  });

  it('setLeadKey change tonalité/gamme', () => {
    usePatternStore.getState().setLeadKey('A', 'phrygian');
    expect(usePatternStore.getState().pattern.lead!.key).toEqual({ root: 'A', scale: 'phrygian' });
  });

  it('setLeadParam clampe 0..1', () => {
    usePatternStore.getState().setLeadParam('cutoff', 2);
    expect(usePatternStore.getState().pattern.lead!.synthParams.cutoff).toBe(1);
  });

  it('setNumSteps redimensionne notes/velocities du lead avec des cases distinctes', () => {
    const { setLeadNote, setNumSteps } = usePatternStore.getState();
    setLeadNote(0, 'C4', true);
    setNumSteps(32);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes).toHaveLength(32);
    expect(lead.notes[31]).toEqual([]);
    lead.notes[31].push('X'); // mutation locale du test
    expect(lead.notes[30]).toEqual([]); // les cases ne partagent pas la même référence
  });

  it('setLeadVoiceType change le timbre et réinitialise les params aux clés du timbre', () => {
    usePatternStore.getState().ensureLead();
    usePatternStore.getState().setLeadNote(0, 'C4', true);
    usePatternStore.getState().applyLeadSound(
      { voiceType: 'supersaw', synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 }, level: 0.8, filter: { type: 'lp', cutoff: 4000, resonance: 0.2 }, sends: { reverb: 0.2, delay: 0.1 } },
      'old-preset',
    );
    usePatternStore.getState().setLeadVoiceType('fmPiano');
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('fmPiano');
    expect(Object.keys(lead.synthParams).sort()).toEqual(['bell', 'brightness', 'cutoff', 'release']);
    expect(lead.notes[0]).toContain('C4'); // les notes survivent au changement de timbre
    expect(usePatternStore.getState().selectedLeadPreset).toBeNull(); // preset obsolète effacé
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });

  it('applyLeadSound pose le voiceType porté par le preset', () => {
    usePatternStore.getState().ensureLead();
    usePatternStore.getState().applyLeadSound(
      {
        voiceType: 'soft',
        synthParams: { cutoff: 0.4, reso: 0.3, attack: 0.2, release: 0.5 },
        level: 0.7,
        filter: { type: 'lp', cutoff: 3000, resonance: 0.2 },
        sends: { reverb: 0.2, delay: 0.1 },
      },
      'soft-preset',
    );
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('soft');
    expect(lead.synthParams.attack).toBe(0.2);
    expect(usePatternStore.getState().selectedLeadPreset).toBe('soft-preset');
  });
});

const prog16 = {
  notes: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : [])),
  velocities: Array(16).fill(0.7),
  key: { root: 'A' as const, scale: 'minor' as const },
};

describe('applyProgression', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('crée un lead par défaut (supersaw) et écrit notes/velocities/key', () => {
    // Force lead à null pour tester la création d'un lead par défaut.
    usePatternStore.setState((s) => ({ pattern: { ...s.pattern, lead: null } }));
    expect(usePatternStore.getState().pattern.lead).toBeNull();
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.notes[1]).toEqual([]);
    expect(lead.velocities[0]).toBe(0.7);
    expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
    expect(lead.voiceType).toBe('supersaw');
  });

  it('préserve le timbre du lead existant (voiceType + synthParams)', () => {
    usePatternStore.getState().setLeadVoiceType('fmPiano');
    usePatternStore.getState().setLeadParam('bell', 0.9);
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('fmPiano');
    expect(lead.synthParams.bell).toBe(0.9);
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
  });

  it('no-op si la longueur ne correspond pas au numSteps courant', () => {
    // Le pattern initial a numSteps=16 ; on passe 32 notes → no-op attendu.
    const leadBefore = usePatternStore.getState().pattern.lead;
    const notes32 = Array.from({ length: 32 }, () => [] as string[]);
    usePatternStore.getState().applyProgression(notes32, Array(32).fill(0.8), prog16.key);
    // Le lead est inchangé (même référence ou même valeur selon qu'il existait déjà).
    expect(usePatternStore.getState().pattern.lead).toBe(leadBefore);
  });

  it('ne modifie pas selectedLeadPreset', () => {
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    expect(usePatternStore.getState().selectedLeadPreset).toBeNull();
  });
});

describe('toggleLeadLegato', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('flips lead.legato', () => {
    const s = usePatternStore.getState();
    s.ensureLead();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(false);
    usePatternStore.getState().toggleLeadLegato();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });

  it('creates the lead if absent then sets legato true', () => {
    // force lead null
    usePatternStore.setState((st) => ({ pattern: { ...st.pattern, lead: null } }));
    usePatternStore.getState().toggleLeadLegato();
    expect(usePatternStore.getState().pattern.lead).not.toBeNull();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });
});

describe('setTrackVoiceType', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('sets the track voiceType and resets synthParams to the engine defaults', () => {
    usePatternStore.getState().setTrackVoiceType(0, '808'); // kick → 808
    const kick = usePatternStore.getState().pattern.tracks[0];
    expect(kick.voiceType).toBe('808');
    expect(Object.keys(kick.synthParams).sort()).toEqual(['decay', 'drive', 'sub', 'tune']);
    expect(kick.synthParams.sub).toBe(0.5);
  });
});

describe('applyVoiceSound × voiceType', () => {
  beforeEach(() => usePatternStore.getState().reset());
  const kickSound: VoiceSound = {
    role: 'kick',
    synthParams: { tune: 0.6, decay: 0.6, punch: 0.6, drive: 0.6 },
    level: 0.8,
    filter: { type: 'lp' as const, cutoff: 20000, resonance: 0.1 },
    sends: { reverb: 0, delay: 0 },
  };

  it('charger un preset après un changement de moteur ramène la piste à un état valide', () => {
    usePatternStore.getState().setTrackVoiceType(0, '808'); // kick → 808
    usePatternStore.getState().applyVoiceSound('kick', kickSound, 'some-id');
    const kick = usePatternStore.getState().pattern.tracks[0];
    expect(kick.voiceType).toBe('909'); // revenu au moteur par défaut
    expect(Object.keys(kick.synthParams).sort()).toEqual(['decay', 'drive', 'punch', 'tune']);
    expect(TrackSchema.safeParse(kick).success).toBe(true); // état valide
  });

  it('changer de moteur remet la sélection de preset de la piste à null', () => {
    usePatternStore.getState().applyVoiceSound('kick', kickSound, 'some-id');
    expect(usePatternStore.getState().selectedPreset.kick).toBe('some-id');
    usePatternStore.getState().setTrackVoiceType(0, '808');
    expect(usePatternStore.getState().selectedPreset.kick).toBeNull();
  });
});
