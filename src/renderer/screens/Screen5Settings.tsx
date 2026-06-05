// ÉCRAN 5 — Settings (provider LLM). Modale sur fond sandbox assombri.
import { ACID } from '../theme';
import { IconChevron, IconRefresh, IconClose, IconEye, IconCheck } from '../components/icons';

/* glyphes neutres par provider (pas de logo de marque) */
function ProviderGlyph({ shape, color }: { shape: string; color: string }) {
  if (shape === 'ring')
    return (
      <svg width="22" height="22" viewBox="0 0 22 22">
        <circle cx="11" cy="11" r="7" fill="none" stroke={color} strokeWidth="2.4" />
      </svg>
    );
  if (shape === 'square')
    return (
      <svg width="22" height="22" viewBox="0 0 22 22">
        <rect x="4" y="4" width="14" height="14" rx="3" fill={color} />
      </svg>
    );
  return (
    <svg width="22" height="22" viewBox="0 0 22 22">
      <path d="M11 3l8 15H3z" fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

type ProviderState = 'ok' | 'warn' | 'off';
interface Provider {
  id: string;
  name: string;
  sub: string;
  shape: string;
  glyph: string;
  status: string;
  state: ProviderState;
  selected: boolean;
}
const PROVIDERS: Provider[] = [
  { id: 'ollama', name: 'Ollama', sub: 'Local · gratuit', shape: 'square', glyph: ACID, status: 'Détecté · 3 modèles', state: 'ok', selected: true },
  { id: 'anthropic', name: 'Anthropic', sub: 'Cloud · Claude', shape: 'ring', glyph: '#8a8a9a', status: 'Clé manquante', state: 'warn', selected: false },
  { id: 'openai', name: 'OpenAI', sub: 'Cloud · GPT', shape: 'tri', glyph: '#8a8a9a', status: 'Non configuré', state: 'off', selected: false },
];

function StatusChip({ state, children }: { state: ProviderState; children: React.ReactNode }) {
  const map: Record<ProviderState, string> = {
    ok: 'text-acid bg-acid/10 border-acid/30',
    warn: 'text-amber bg-amber/10 border-amber/30',
    off: 'text-muted bg-deep border-edge',
  };
  return (
    <span className={'inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border ' + map[state]}>
      {state === 'ok' && <IconCheck s={11} />}
      {children}
    </span>
  );
}

function ProviderCard({ p }: { p: Provider }) {
  return (
    <button
      className={
        'relative text-left rounded-xl border p-3.5 transition-colors ' +
        (p.selected ? 'bg-elevated border-acid/50' : 'bg-deep border-edge hover:border-edge/80')
      }
      style={p.selected ? { boxShadow: '0 0 0 1px #00ff9d33' } : {}}
    >
      <div className="flex items-start justify-between">
        <div className="w-10 h-10 rounded-lg bg-deep border border-edge grid place-items-center">
          <ProviderGlyph shape={p.shape} color={p.glyph} />
        </div>
        {/* radio */}
        <span className={'w-4 h-4 rounded-full border-2 grid place-items-center ' + (p.selected ? 'border-acid' : 'border-edge')}>
          {p.selected && <span className="w-2 h-2 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} />}
        </span>
      </div>
      <div className="mt-3 text-[14px] font-semibold">{p.name}</div>
      <div className="text-[11px] text-muted mb-2.5">{p.sub}</div>
      <StatusChip state={p.state}>{p.status}</StatusChip>
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-[12px] font-medium text-txt/90">{label}</label>
        {hint && <span className="font-mono text-[10px] text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on }: { on: boolean }) {
  return (
    <button className={'relative w-10 h-6 rounded-full transition-colors ' + (on ? 'bg-acid' : 'bg-edge')}>
      <span className={'absolute top-0.5 w-5 h-5 rounded-full bg-deep transition-all ' + (on ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

export default function Screen5Settings() {
  return (
    <div className="h-full dotgrid grid place-items-center p-6 relative">
      {/* backdrop assombri */}
      <div className="absolute inset-0 bg-deep/70" />

      <div
        className="relative w-full max-w-[680px] max-h-full flex flex-col bg-surface border border-edge rounded-2xl overflow-hidden"
        style={{ boxShadow: '0 24px 80px #000a' }}
      >
        {/* header */}
        <div className="shrink-0 flex items-center justify-between px-5 h-14 border-b border-edge">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[15px] font-semibold">Paramètres</h2>
            <span className="font-mono text-[11px] text-muted">· Tuteur IA</span>
          </div>
          <button className="w-8 h-8 rounded-lg grid place-items-center text-muted hover:text-txt hover:bg-elevated transition">
            <IconClose s={18} />
          </button>
        </div>

        {/* body */}
        <div className="overflow-y-auto px-5 py-5 flex flex-col gap-6">
          {/* PROVIDER */}
          <section>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted mb-3">Provider du tuteur</h3>
            <div className="grid grid-cols-3 gap-3">
              {PROVIDERS.map((p) => (
                <ProviderCard key={p.id} p={p} />
              ))}
            </div>
          </section>

          {/* OLLAMA (actif) */}
          <section className="rounded-xl border border-acid/30 bg-acid/[0.03] p-4 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-acid" />
              <h3 className="text-[13px] font-semibold">
                Ollama <span className="text-muted font-normal">· actif</span>
              </h3>
            </div>
            <Field label="URL du serveur" hint="défaut · localhost:11434">
              <div className="flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-txt/90">
                http://localhost:11434
              </div>
            </Field>
            <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
              <Field label="Modèle" hint="3 installés">
                <button className="flex items-center justify-between h-9 px-3 rounded-lg bg-deep border border-edge hover:border-edge/80 transition">
                  <span className="font-mono text-[13px] text-txt/90">llama3.1:8b</span>
                  <IconChevron s={15} className="text-muted" />
                </button>
              </Field>
              <button className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-deep border border-edge text-muted text-[12px] hover:text-acid hover:border-acid/40 transition">
                <IconRefresh s={14} /> Rafraîchir
              </button>
            </div>
            {/* modèles détectés */}
            <div className="flex flex-wrap gap-1.5">
              {['llama3.1:8b', 'mistral:7b', 'qwen2.5:7b'].map((m, i) => (
                <span
                  key={m}
                  className={
                    'font-mono text-[10px] px-2 py-1 rounded-md border ' +
                    (i === 0 ? 'text-acid bg-acid/10 border-acid/30' : 'text-muted bg-deep border-edge')
                  }
                >
                  {m}
                </span>
              ))}
            </div>
          </section>

          {/* ANTHROPIC */}
          <section className="rounded-xl border border-edge bg-deep/40 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold">
                Anthropic <span className="text-muted font-normal">· Claude</span>
              </h3>
              <StatusChip state="warn">Clé manquante</StatusChip>
            </div>
            <Field label="Clé API" hint="stockée chiffrée · keychain">
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-muted tracking-wider">
                  <span className="flex-1">sk-ant-•••••••••••••••••••••</span>
                  <button className="text-muted hover:text-txt transition">
                    <IconEye s={16} />
                  </button>
                </div>
                <button className="h-9 px-3.5 rounded-lg bg-elevated border border-edge text-txt/90 text-[12px] font-medium hover:border-acid/40 hover:text-acid transition">
                  Tester la connexion
                </button>
              </div>
            </Field>
          </section>

          {/* AVANCÉ (collapsable, ouvert) */}
          <section className="rounded-xl border border-edge bg-deep/40">
            <button className="w-full flex items-center justify-between px-4 h-11">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Avancé</span>
              <IconChevron s={16} className="text-muted rotate-180" />
            </button>
            <div className="px-4 pb-4 flex flex-col gap-4 border-t border-edge/60 pt-4">
              {/* température */}
              <Field label="Température" hint="0.70">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-1.5 rounded-full bg-deep border border-edge relative">
                    <div className="absolute left-0 top-0 bottom-0 w-[70%] rounded-full bg-acid" />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-txt border-2 border-deep cursor-grab hover:scale-110 transition"
                      style={{ left: 'calc(70% - 7px)' }}
                    />
                  </div>
                  <span className="font-mono text-[12px] text-muted">précis ←→ créatif</span>
                </div>
              </Field>
              {/* max tokens + cache */}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Max tokens">
                  <div className="flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-txt/90">
                    4096
                  </div>
                </Field>
                <div className="flex items-end justify-between">
                  <Field label="Cache prompt système" hint="recommandé">
                    <div className="h-9 flex items-center text-[11px] text-muted">Réduit la latence &amp; les coûts</div>
                  </Field>
                  <div className="pb-1.5">
                    <Toggle on={true} />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* footer */}
        <div className="shrink-0 flex items-center justify-between px-5 h-14 border-t border-edge bg-surface">
          <span className="font-mono text-[11px] text-muted">Les modifications s'appliquent à la prochaine requête</span>
          <div className="flex gap-2">
            <button className="h-9 px-4 rounded-lg bg-deep border border-edge text-muted text-[13px] hover:text-txt transition">
              Annuler
            </button>
            <button className="h-9 px-5 rounded-lg bg-acid text-deep text-[13px] font-semibold hover:brightness-110 transition">
              Enregistrer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
