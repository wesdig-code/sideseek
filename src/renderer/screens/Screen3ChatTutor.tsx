// ÉCRAN 3 — ChatTutor en détail. Zoom sur la colonne de droite.
import { ACID, MAGENTA } from '../theme';
import { IconPlay, IconChevron, IconLink, IconSend, IconPlus, IconAlert, IconRefresh } from '../components/icons';
import { WaveMini, GridMini } from '../components/primitives';

/* avatar abstrait (anneaux concentriques, pas de visage) */
function TutorAvatar({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36">
      <rect x="1" y="1" width="34" height="34" rx="9" fill="#0a0a0f" stroke="#2a2a3a" />
      <circle cx="18" cy="18" r="9" fill="none" stroke={ACID} strokeWidth="1.2" opacity="0.35" />
      <circle cx="18" cy="18" r="5.5" fill="none" stroke={ACID} strokeWidth="1.4" opacity="0.6" />
      <circle cx="18" cy="18" r="2.4" fill={ACID} style={{ filter: 'drop-shadow(0 0 4px #00ff9d)' }} />
    </svg>
  );
}

function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-br-md bg-elevated border border-edge px-4 py-2.5 text-[14px] leading-relaxed text-txt/95">
        {children}
      </div>
    </div>
  );
}
function TutorMsg({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="shrink-0 mt-0.5">
        <TutorAvatar size={32} />
      </div>
      <div className="min-w-0 flex-1 text-[14px] leading-relaxed text-txt/90 space-y-2.5">{children}</div>
    </div>
  );
}

/* card Pattern — état ACTIF (déjà chargé dans la sandbox) */
function PatternCardActive() {
  return (
    <div
      className="rounded-xl bg-deep border border-acid/40 overflow-hidden"
      style={{ boxShadow: '0 0 0 1px #00ff9d22, 0 0 16px #00ff9d11' }}
    >
      <div className="px-3.5 pt-3 pb-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wide text-muted">Pattern</span>
            <span className="flex items-center gap-1 text-[9px] font-mono uppercase text-acid">
              <span className="w-1.5 h-1.5 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} />
              Actif
            </span>
          </div>
          <div className="text-[14px] font-semibold text-txt mt-1">Groove hard techno 150</div>
          <div className="text-[11px] text-muted font-mono">hard techno · 150 BPM · 4 pistes</div>
        </div>
      </div>
      {/* preview grille 16 pas */}
      <div className="px-3.5 pb-3">
        <div className="rounded-lg bg-surface border border-edge/60 p-2.5">
          <GridMini
            color={ACID}
            rows={[
              [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
              [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
              [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
              [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0],
            ]}
          />
        </div>
      </div>
      <div className="flex items-center gap-2 px-3.5 pb-3">
        <div className="flex-1 h-8 rounded-lg bg-acid/10 border border-acid/30 text-acid text-[12px] font-semibold flex items-center justify-center gap-1.5">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12l5 5L20 6" />
          </svg>
          Chargé dans la sandbox
        </div>
        <button className="px-3 h-8 rounded-lg bg-deep border border-edge text-muted text-[12px] hover:text-txt hover:border-edge/80 transition">
          Recharger
        </button>
      </div>
    </div>
  );
}

/* card Preset — état CHARGEABLE (hover montre Charger) */
function PresetCardLoadable() {
  return (
    <div className="group rounded-xl bg-deep border border-edge hover:border-magenta/40 transition-colors overflow-hidden">
      <div className="px-3.5 pt-3 pb-2 flex items-start justify-between gap-3">
        <div>
          <span className="font-mono text-[9px] uppercase tracking-wide text-muted">Preset · Kit</span>
          <div className="text-[14px] font-semibold text-txt mt-1">Kick frenchcore</div>
          <div className="text-[11px] text-muted font-mono">frenchcore · 148 BPM · distorted</div>
        </div>
        <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-magenta/10 text-magenta uppercase">Kick</span>
      </div>
      <div className="px-3.5 pb-2.5">
        <WaveMini color={MAGENTA} seed={[9, 4, 2, 2, 8, 3, 2, 2, 9, 4, 2, 2, 8, 3, 2, 2]} />
      </div>
      <button className="w-full h-9 bg-deep border-t border-edge text-txt/80 text-[12px] font-semibold flex items-center justify-center gap-1.5 group-hover:bg-acid group-hover:text-deep group-hover:border-acid transition">
        <IconPlay s={13} /> Charger ce kick
      </button>
    </div>
  );
}

export default function Screen3ChatTutor() {
  return (
    <div className="h-full dotgrid grid place-items-center p-6">
      {/* panneau chat (zoom colonne droite) */}
      <div className="w-full max-w-[520px] h-full max-h-[920px] flex flex-col bg-surface border border-edge rounded-2xl overflow-hidden">
        {/* header */}
        <div className="shrink-0 flex items-center gap-3 px-4 h-16 border-b border-edge bg-surface">
          <TutorAvatar size={38} />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold flex items-center gap-2">Mentor</div>
            <div className="text-[11px] text-muted">Tuteur prod électronique · techno / hardcore</div>
          </div>
          <div className="flex-1" />
          {/* badge provider actif */}
          <button className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-deep border border-edge hover:border-edge/80 transition font-mono text-[11px] text-acid">
            <span className="w-1.5 h-1.5 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} /> Ollama
            <span className="text-muted/70 text-[10px]">llama3.1</span>
            <IconChevron s={12} className="text-muted" />
          </button>
        </div>

        {/* thread */}
        <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-5">
          <UserBubble>
            Salut. Je pars d'une page blanche en hard techno — t'as un groove de base qui tape pour que je bidouille
            dessus&nbsp;?
          </UserBubble>

          <TutorMsg>
            <p>La recette classique en 150&nbsp;:</p>
            <p className="text-txt/75">
              Kick <span className="text-acid">four-on-the-floor</span>, clap sur les temps 2 et 4, hats en 16th pour la
              nervosité, et une basse acid qui tourne autour du kick. La clé&nbsp;: le{' '}
              <span className="text-acid">sidechain</span> — la basse doit respirer à chaque kick. Je te charge un pattern
              de départ&nbsp;?
            </p>
            <PatternCardActive />
          </TutorMsg>

          <UserBubble>Nickel, ça tourne. Par contre le kick manque de punch, il se perd dans la disto.</UserBubble>

          <TutorMsg>
            <p className="text-txt/75">
              Prends un kick déjà saturé plutôt que d'empiler les plugins. Celui-ci est un frenchcore distordu à 148 —
              repitché à 150 il claque sans charger le CPU. Écoute&nbsp;:
            </p>
            <PresetCardLoadable />
          </TutorMsg>

          {/* message d'erreur */}
          <div className="flex items-center gap-2.5 rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 text-[13px] text-danger/90">
            <IconAlert s={16} />
            <span className="flex-1">Ollama injoignable — le modèle local n'a pas répondu (timeout 30&nbsp;s).</span>
            <button className="flex items-center gap-1 font-mono text-[12px] underline underline-offset-2 hover:text-danger">
              <IconRefresh s={13} /> Réessayer
            </button>
          </div>

          <UserBubble>Et la resonance de l'acid, je la pousse jusqu'où sans que ça siffle&nbsp;?</UserBubble>

          {/* streaming : le tuteur écrit */}
          <TutorMsg>
            <div className="flex items-center gap-1.5 pt-1">
              <span className="w-1.5 h-1.5 rounded-full bg-acid typing-dot" style={{ animationDelay: '0s' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-acid typing-dot" style={{ animationDelay: '0.2s' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-acid typing-dot" style={{ animationDelay: '0.4s' }} />
            </div>
          </TutorMsg>
        </div>

        {/* input */}
        <div className="shrink-0 p-3 border-t border-edge bg-surface">
          {/* indicateur couplage sandbox */}
          <div className="flex items-center gap-2 mb-2 px-2.5 py-1.5 rounded-lg bg-acid/[0.07] border border-acid/20">
            <IconLink s={14} className="text-acid" />
            <span className="text-[11px] text-acid/90">Le tuteur voit ton pattern courant</span>
            <span className="font-mono text-[10px] text-muted">hard techno · 150 BPM · 16 pas</span>
            <div className="flex-1" />
            <button className="text-[10px] font-mono text-muted hover:text-txt transition">découpler</button>
          </div>
          {/* textarea expandable avec brouillon */}
          <div className="rounded-xl bg-deep border border-acid/40 transition-colors p-3">
            <div className="text-[14px] text-txt/90 leading-relaxed min-h-[44px]">
              Donne-moi une plage de réglages safe pour la reso du filtre, et comment compenser le volume quand je la
              pousse
              <span className="inline-block w-[2px] h-[15px] align-middle bg-acid ml-0.5 typing-dot" />
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-edge/60">
              <div className="flex items-center gap-3 text-muted">
                <button className="hover:text-txt transition" title="Joindre un preset">
                  <IconPlus s={16} />
                </button>
                <span className="font-mono text-[10px] text-muted/60">⏎ envoyer · ⇧⏎ nouvelle ligne</span>
              </div>
              <button
                className="w-9 h-9 rounded-lg bg-acid text-deep grid place-items-center hover:brightness-110 transition"
                style={{ boxShadow: '0 0 12px #00ff9d44' }}
              >
                <IconSend s={17} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
