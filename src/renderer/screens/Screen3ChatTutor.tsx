import { useMemo, useRef, useState } from 'react';
import { useChatStore } from '../store/chat-store';
import { usePatternStore } from '../store/pattern-store';
import { TutorClient } from '../tutor/client';
import { serializeSnapshot } from '../tutor/snapshot';
import type { ContentBlock } from '../../shared/chat-schema';

function renderBlocks(content: ContentBlock[]) {
  return content.map((b, i) => {
    if (b.type === 'text')
      return (
        <p key={i} className="text-txt/90 whitespace-pre-wrap">
          {b.text}
        </p>
      );
    if (b.type === 'tool_use')
      return (
        <div
          key={i}
          className="rounded-lg bg-deep border border-acid/30 px-3 py-2 text-[12px] text-acid font-mono"
        >
          ▶ {b.name}
        </div>
      );
    return null; // tool_result : interne, pas affiché
  });
}

export default function Screen3ChatTutor() {
  const { messages, isStreaming, streamingText, error } = useChatStore();
  const pattern = usePatternStore((s) => s.pattern);
  const client = useMemo(() => new TutorClient(), []);
  const [input, setInput] = useState('');
  const lastUser = useRef('');

  const submit = () => {
    const text = input.trim();
    if (!text || isStreaming) return;
    lastUser.current = text;
    setInput('');
    void client.send(text);
  };

  const retry = () => {
    if (lastUser.current) void client.send(lastUser.current);
  };

  return (
    <div className="h-full flex flex-col bg-surface">
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-5">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex gap-3'}>
            <div
              className={
                m.role === 'user'
                  ? 'max-w-[80%] rounded-2xl bg-elevated border border-edge px-4 py-2.5 text-[14px]'
                  : 'min-w-0 flex-1 text-[14px] space-y-2.5'
              }
            >
              {renderBlocks(m.content)}
            </div>
          </div>
        ))}
        {isStreaming && <p className="text-txt/70 whitespace-pre-wrap">{streamingText}</p>}
        {error && (
          <div className="flex items-center gap-2.5 rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 text-[13px] text-danger/90">
            <span className="flex-1">{error}</span>
            <button onClick={retry} className="underline">
              Réessayer
            </button>
          </div>
        )}
      </div>
      <div className="shrink-0 p-3 border-t border-edge">
        <div className="text-[10px] font-mono text-muted mb-1">
          Le tuteur voit : {serializeSnapshot(pattern).split('\n')[0]}
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Demande un groove, un preset, un conseil…"
          className="w-full bg-deep border border-acid/40 rounded-xl p-3 text-[14px] text-txt/90 resize-none"
          rows={2}
        />
      </div>
    </div>
  );
}
