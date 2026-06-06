import { create } from 'zustand';
import type { ContentBlock, Message } from '../../shared/chat-schema';

interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  streamingText: string;
  error: string | null;

  reset: () => void;
  appendUser: (text: string) => void;
  appendMessage: (m: Message) => void;
  startStreaming: () => void;
  pushDelta: (text: string) => void;
  commitAssistant: (content: ContentBlock[]) => void;
  setError: (msg: string | null) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  isStreaming: false,
  streamingText: '',
  error: null,

  reset: () => set({ messages: [], isStreaming: false, streamingText: '', error: null }),
  appendUser: (text) =>
    set((s) => ({ messages: [...s.messages, { role: 'user', content: [{ type: 'text', text }] }] })),
  appendMessage: (m) => set((s) => ({ messages: [...s.messages, m] })),
  startStreaming: () => set({ isStreaming: true, streamingText: '', error: null }),
  pushDelta: (text) => set((s) => ({ streamingText: s.streamingText + text })),
  commitAssistant: (content) =>
    set((s) => ({
      messages: [...s.messages, { role: 'assistant', content }],
      isStreaming: false,
      streamingText: '',
    })),
  setError: (msg) => set({ error: msg, isStreaming: false }),
}));
