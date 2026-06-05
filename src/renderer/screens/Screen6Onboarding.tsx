// ÉCRAN 6 — Onboarding premier lancement (Ollama non détecté + pas de clé).
import { ACID } from '../theme';
import { IconRefresh, IconExt, IconArrow } from '../components/icons';

/* motif sequencer décoratif (rappelle la sandbox) */
function StepMotif() {
  const cells = [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0];
  return (
    <div className="flex gap-1.5 justify-center">
      {cells.map((c, i) => (
        <div
          key={i}
          className="w-3 h-3 rounded-[2px]"
          style={{
            background: c ? ACID : '#1c1c28',
            opacity: c ? 0.4 + (i % 4 === 0 ? 0.6 : 0.2) : 1,
            boxShadow: c && i % 4 === 0 ? '0 0 6px #00ff9d88' : 'none',
          }}
        />
      ))}
    </div>
  );
}

function OptionGlyph({ shape }: { shape: string }) {
  if (shape === 'square')
    return (
      <svg width="26" height="26" viewBox="0 0 26 26">
        <rect x="5" y="5" width="16" height="16" rx="3.5" fill={ACID} />
      </svg>
    );
  return (
    <svg width="26" height="26" viewBox="0 0 26 26">
      <circle cx="13" cy="13" r="8" fill="none" stroke={ACID} strokeWidth="2.6" />
    </svg>
  );
}

export default function Screen6Onboarding() {
  return (
    <div className="h-full grid place-items-center px-6 py-10 overflow-y-auto">
      <div className="w-full max-w-[860px] flex flex-col items-center">
        {/* logo */}
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-8 h-8 rounded-[6px] bg-surface border border-edge grid place-items-center">
            <div className="w-3.5 h-3.5 rotate-45 bg-acid" style={{ boxShadow: '0 0 10px #00ff9d99' }} />
          </div>
          <span className="font-mono text-[17px] font-bold tracking-tight">Sideseek</span>
        </div>

        {/* motif + titre */}
        <StepMotif />
        <h1 className="mt-7 text-[34px] font-bold tracking-tight text-center">Configurons ton tuteur</h1>
        <p className="mt-3 text-[15px] text-muted text-center max-w-[520px] leading-relaxed">
          Le mentor a besoin d'un moteur d'IA pour répondre, t'expliquer et charger des patterns dans la sandbox.
          Choisis-en un — tu pourras en changer à tout moment.
        </p>

        {/* options */}
        <div className="mt-10 w-full grid grid-cols-2 gap-5">
          {/* Option A — Claude */}
          <div className="rounded-2xl bg-surface border border-edge p-6 flex flex-col">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-xl bg-deep border border-edge grid place-items-center">
                <OptionGlyph shape="ring" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted px-2 py-1 rounded-md bg-deep border border-edge">
                Cloud
              </span>
            </div>
            <h2 className="mt-4 text-[18px] font-semibold">J'ai une clé Claude API</h2>
            <p className="mt-1.5 text-[13px] text-muted leading-relaxed flex-1">
              Réponses rapides et qualité maximale. Facturé à l'usage par Anthropic.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <input
                type="password"
                placeholder="sk-ant-..."
                className="h-10 px-3 rounded-lg bg-deep border border-edge focus:border-acid/50 outline-none font-mono text-[13px] text-txt placeholder:text-muted/50 transition"
              />
              <button className="h-10 rounded-lg bg-acid text-deep text-[14px] font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 transition">
                Valider la clé <IconArrow s={16} />
              </button>
              <a className="text-[11px] text-muted hover:text-acid transition inline-flex items-center gap-1 self-center mt-0.5 cursor-pointer">
                Où trouver ma clé&nbsp;? <IconExt s={12} />
              </a>
            </div>
          </div>

          {/* Option B — Ollama (recommandé) */}
          <div className="relative rounded-2xl bg-surface border border-acid/40 p-6 flex flex-col glow-acid">
            <span className="absolute -top-2.5 left-6 font-mono text-[10px] uppercase tracking-wide text-deep bg-acid px-2 py-0.5 rounded-md font-bold">
              Recommandé
            </span>
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-xl bg-deep border border-edge grid place-items-center">
                <OptionGlyph shape="square" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wide text-acid px-2 py-1 rounded-md bg-acid/10 border border-acid/30">
                Local · gratuit
              </span>
            </div>
            <h2 className="mt-4 text-[18px] font-semibold">Installer Ollama</h2>
            <p className="mt-1.5 text-[13px] text-muted leading-relaxed flex-1">
              100&nbsp;% local, tourne sur ta machine, aucun coût ni clé. Idéal pour bidouiller hors-ligne.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <a className="h-10 rounded-lg bg-deep border border-edge text-txt/90 text-[13px] font-medium flex items-center justify-center gap-1.5 hover:border-acid/40 hover:text-acid transition cursor-pointer">
                Guide d'installation <IconExt s={13} />
              </a>
              <button className="h-10 rounded-lg bg-elevated border border-acid/40 text-acid text-[14px] font-semibold flex items-center justify-center gap-1.5 hover:bg-acid/10 transition">
                <IconRefresh s={15} /> J'ai installé Ollama
              </button>
              <span className="text-[11px] text-muted self-center mt-0.5 inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-muted/60" /> Aucune installation détectée pour l'instant
              </span>
            </div>
          </div>
        </div>

        {/* skip */}
        <button className="mt-9 text-[13px] text-muted hover:text-txt transition inline-flex items-center gap-2">
          Continuer sans tuteur
          <span className="font-mono text-[11px] text-muted/60">· mode sandbox seul</span>
          <IconArrow s={14} className="opacity-60" />
        </button>
      </div>
    </div>
  );
}
