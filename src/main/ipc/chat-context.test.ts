import { describe, it, expect } from 'vitest';
import { withSnapshot, toolsFor } from './chat-context';
import { PATTERN_TOOLS, SONG_TOOLS } from '../llm/tools';
import type { Message } from '../../shared/chat-schema';

const msgs: Message[] = [{ role: 'user', content: [{ type: 'text', text: 'salut' }] }];

describe('toolsFor', () => {
  it('song → SONG_TOOLS', () => {
    expect(toolsFor('song')).toBe(SONG_TOOLS);
  });
  it('pattern → PATTERN_TOOLS', () => {
    expect(toolsFor('pattern')).toBe(PATTERN_TOOLS);
  });
});

describe('withSnapshot', () => {
  it('libelle « sandbox » pour la surface pattern', () => {
    const out = withSnapshot(msgs, 'SNAP', 'pattern');
    const head = out[0].content[0];
    expect(head.type === 'text' && head.text).toContain('sandbox');
    expect(head.type === 'text' && head.text).toContain('SNAP');
  });
  it('libelle « arrangement » pour la surface song', () => {
    const out = withSnapshot(msgs, 'SNAP', 'song');
    const head = out[0].content[0];
    expect(head.type === 'text' && head.text).toContain('arrangement');
  });
  it('ne mute pas le tableau d\'entrée', () => {
    withSnapshot(msgs, 'SNAP', 'song');
    expect(msgs[0].content.length).toBe(1);
  });
});
