import { useMemo, useState } from 'react';
import { useChatStore } from '../store/chat-store';
import { usePatternStore } from '../store/pattern-store';
import { TutorClient } from '../tutor/client';
import { serializeSnapshot } from '../tutor/snapshot';
import type { ContentBlock } from '../../shared/chat-schema';

const SUGGESTIONS = [
  'Donne-moi un groove hard techno',
  'Explique-moi le sidechain',
  'Propose un preset de basse acid',
];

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

  const sendText = (raw: string) => {
    const text = raw.trim();
    if (!text || isStreaming) return;
    setInput('');
    void client.send(text);
  };

  const submit = () => sendText(input);

  // Rejoue depuis l'état courant (le message user est déjà dans le thread) — pas de ré-ajout.
  const retry = () => {
    void client.retry();
  };

  const showEmptyState = messages.length === 0 && !isStreaming;

  return (
    <div className="h-full flex flex-col bg-surface">
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-5">
        {showEmptyState && (
          <div className="m-auto max-w-[340px] text-center flex flex-col items-center gap-4">
            <div className="text-acid font-mono text-[11px] tracking-[0.2em] uppercase">Tuteur</div>
            <p className="text-[14px] text-txt/80 leading-relaxed">
              Salut, je suis ton tuteur prod électronique. Je connais FL Studio et 17 sous-genres
              (techno, hardcore, psy, trance, dnb…). Pose-moi une question, ou pars d'une amorce :
            </p>
            <div className="flex flex-col gap-2 w-full">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendText(s)}
                  className="text-left text-[13px] text-txt/90 rounded-xl bg-deep border border-edge hover:border-acid/50 px-3.5 py-2.5 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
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
          name="tutor-message"
          aria-label="Message au tuteur"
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
