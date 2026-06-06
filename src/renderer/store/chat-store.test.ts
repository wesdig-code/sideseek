import { describe, it, expect, beforeEach } from 'vitest';
import { useChatStore } from './chat-store';

beforeEach(() => useChatStore.getState().reset());

describe('chat-store', () => {
  it('append un message user', () => {
    useChatStore.getState().appendUser('salut');
    const { messages } = useChatStore.getState();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ role: 'user', content: [{ type: 'text', text: 'salut' }] });
  });

  it('accumule un tour assistant via deltas puis commit', () => {
    const st = useChatStore.getState();
    st.startStreaming();
    st.pushDelta('Voici ');
    st.pushDelta('un kick.');
    expect(useChatStore.getState().streamingText).toBe('Voici un kick.');
    st.commitAssistant([{ type: 'text', text: 'Voici un kick.' }]);
    const s = useChatStore.getState();
    expect(s.isStreaming).toBe(false);
    expect(s.streamingText).toBe('');
    expect(s.messages.at(-1)).toMatchObject({ role: 'assistant' });
  });

  it('stocke une erreur', () => {
    useChatStore.getState().setError('boom');
    expect(useChatStore.getState().error).toBe('boom');
  });
});
