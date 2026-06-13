// ÉCRAN 5 — Settings (provider LLM). Câblé : charge au montage, Enregistrer / Annuler.
// State local de formulaire (modale ponctuelle, seul settings.json est partagé).
import { useEffect, useState } from 'react';
import { ACID } from '../theme';
import { useDismissable } from '../hooks/useDismissable';
import { IconChevron, IconRefresh, IconClose, IconEye, IconCheck, IconAlert } from '../components/icons';
import type { Settings } from '../../shared/settings-schema';
import { DEFAULT_SETTINGS } from '../../shared/settings-schema';
import {
  getSettings,
  setSettings,
  hasAnthropicKey as fetchHasKey,
  setAnthropicKey as saveKey,
  testConnection,
  listOllamaModels,
} from '../settings/client';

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

type ChipState = 'ok' | 'warn' | 'off';
function StatusChip({ state, children }: { state: ChipState; children: React.ReactNode }) {
  const map: Record<ChipState, string> = {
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

function SoonBadge() {
  return <span className="font-mono text-[9px] uppercase tracking-wider text-muted border border-edge rounded px-1.5 py-0.5">bientôt</span>;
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

interface ProviderMeta {
  id: 'ollama' | 'anthropic' | 'openai';
  name: string;
  sub: string;
  shape: string;
  disabled?: boolean;
}
const PROVIDERS: ProviderMeta[] = [
  { id: 'ollama', name: 'Ollama', sub: 'Local · gratuit', shape: 'square' },
  { id: 'anthropic', name: 'Anthropic', sub: 'Cloud · Claude', shape: 'ring' },
  { id: 'openai', name: 'OpenAI', sub: 'Cloud · GPT', shape: 'tri', disabled: true },
];

type TestResult = { state: ChipState; detail: string } | null;

export default function Screen5Settings({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<Settings>(DEFAULT_SETTINGS);
  const [keyExists, setKeyExists] = useState(false);
  const [keyInput, setKeyInput] = useState(''); // vide = ne pas toucher la clé existante
  const [showKey, setShowKey] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [test, setTest] = useState<TestResult>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Échap ferme la modale ; le clic-extérieur est déjà géré par le backdrop ci-dessous.
  useDismissable({ onDismiss: onClose, outsideClick: false });

  // Charge au montage : settings + présence de clé + modèles Ollama.
  async function load() {
    const s = await getSettings();
    setForm(s);
    setKeyExists(await fetchHasKey());
    setKeyInput('');
    setTest(null);
    setBanner(null);
    if (s.provider === 'ollama') void refreshModels(s.ollamaUrl);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshModels(url: string) {
    const r = await listOllamaModels(url);
    if ('models' in r) setOllamaModels(r.models);
    else setBanner({ kind: 'error', text: r.error });
  }

  async function runTest() {
    setTest(null);
    const r = await testConnection({
      provider: form.provider,
      ollamaUrl: form.ollamaUrl,
      anthropicKey: keyInput || undefined,
    });
    setTest({ state: r.ok ? 'ok' : 'warn', detail: r.detail });
  }

  async function save() {
    setBanner(null);
    // 1) clé d'abord (si saisie) — champ vide laissé tel quel : on ne touche pas la clé existante
    if (keyInput) {
      const rk = await saveKey(keyInput);
      if ('error' in rk) {
        setBanner({ kind: 'error', text: rk.error });
        return;
      }
      setKeyExists(true);
      setKeyInput('');
    }
    // 2) réglages
    const rs = await setSettings(form);
    if ('error' in rs) {
      setBanner({ kind: 'error', text: rs.error });
      return;
    }
    setBanner({ kind: 'ok', text: 'Réglages enregistrés. La prochaine requête les utilisera.' });
  }

  function selectProvider(id: Settings['provider']) {
    setForm((f) => ({ ...f, provider: id }));
    setTest(null); // un test concerne un provider : on l'efface au changement
  }

  const isOllama = form.provider === 'ollama';
  const isAnthropic = form.provider === 'anthropic';

  return (
    <div className="h-full dotgrid grid place-items-center p-6 relative">
      <div className="absolute inset-0 bg-deep/70" onClick={onClose} />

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
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
          >
            <IconClose s={18} />
          </button>
        </div>

        {/* body */}
        <div className="overflow-y-auto px-5 py-5 flex flex-col gap-6">
          {/* PROVIDER */}
          <section>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted mb-3">Provider du tuteur</h3>
            <div className="grid grid-cols-3 gap-3">
              {PROVIDERS.map((p) => {
                const selected = form.provider === p.id;
                return (
                  <button
                    key={p.id}
                    disabled={p.disabled}
                    onClick={() => !p.disabled && selectProvider(p.id as Settings['provider'])}
                    className={
                      'relative text-left rounded-xl border p-3.5 transition-colors ' +
                      (p.disabled
                        ? 'bg-deep border-edge opacity-50 cursor-not-allowed'
                        : selected
                          ? 'bg-elevated border-acid/50'
                          : 'bg-deep border-edge hover:border-edge/80')
                    }
                    style={selected ? { boxShadow: '0 0 0 1px #00ff9d33' } : {}}
                  >
                    <div className="flex items-start justify-between">
                      <div className="w-10 h-10 rounded-lg bg-deep border border-edge grid place-items-center">
                        <ProviderGlyph shape={p.shape} color={selected ? ACID : '#8a8a9a'} />
                      </div>
                      <span className={'w-4 h-4 rounded-full border-2 grid place-items-center ' + (selected ? 'border-acid' : 'border-edge')}>
                        {selected && <span className="w-2 h-2 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} />}
                      </span>
                    </div>
                    <div className="mt-3 text-[14px] font-semibold flex items-center gap-1.5">
                      {p.name}
                      {p.disabled && <SoonBadge />}
                    </div>
                    <div className="text-[11px] text-muted">{p.sub}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* OLLAMA */}
          {isOllama && (
            <section className="rounded-xl border border-acid/30 bg-acid/[0.03] p-4 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-acid" />
                <h3 className="text-[13px] font-semibold">
                  Ollama <span className="text-muted font-normal">· actif</span>
                </h3>
              </div>
              <Field label="URL du serveur" hint="lecture seule · bientôt éditable">
                <div className="flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-muted">
                  {form.ollamaUrl}
                </div>
              </Field>
              <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
                <Field label="Modèle" hint={`${ollamaModels.length} installés`}>
                  <select
                    value={form.ollamaModel}
                    onChange={(e) => setForm((f) => ({ ...f, ollamaModel: e.target.value }))}
                    className="h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-txt/90"
                  >
                    {/* garde la valeur courante visible même si /api/tags ne l'a pas renvoyée */}
                    {!ollamaModels.includes(form.ollamaModel) && <option value={form.ollamaModel}>{form.ollamaModel}</option>}
                    {ollamaModels.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </Field>
                <button
                  onClick={() => void refreshModels(form.ollamaUrl)}
                  className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-deep border border-edge text-muted text-[12px] hover:text-acid hover:border-acid/40 transition"
                >
                  <IconRefresh s={14} /> Rafraîchir
                </button>
              </div>
              {ollamaModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ollamaModels.map((m) => (
                    <span
                      key={m}
                      className={
                        'font-mono text-[10px] px-2 py-1 rounded-md border ' +
                        (m === form.ollamaModel ? 'text-acid bg-acid/10 border-acid/30' : 'text-muted bg-deep border-edge')
                      }
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
              <button
                onClick={() => void runTest()}
                className="self-start h-9 px-3.5 rounded-lg bg-elevated border border-edge text-txt/90 text-[12px] font-medium hover:border-acid/40 hover:text-acid transition"
              >
                Tester la connexion
              </button>
              {test && <StatusChip state={test.state}>{test.detail}</StatusChip>}
            </section>
          )}

          {/* ANTHROPIC */}
          {isAnthropic && (
            <section className="rounded-xl border border-edge bg-deep/40 p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold">
                  Anthropic <span className="text-muted font-normal">· Claude</span>
                </h3>
                <StatusChip state={keyExists ? 'ok' : 'warn'}>{keyExists ? 'Clé enregistrée' : 'Clé manquante'}</StatusChip>
              </div>
              <Field label="Clé API" hint="stockée chiffrée · safeStorage">
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px]">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder={keyExists ? 'sk-ant-•••• (laisser vide pour conserver)' : 'sk-ant-...'}
                      className="flex-1 bg-transparent outline-none text-txt/90 placeholder:text-muted"
                    />
                    <button onClick={() => setShowKey((v) => !v)} className="text-muted hover:text-txt transition">
                      <IconEye s={16} />
                    </button>
                  </div>
                  <button
                    onClick={() => void runTest()}
                    className="h-9 px-3.5 rounded-lg bg-elevated border border-edge text-txt/90 text-[12px] font-medium hover:border-acid/40 hover:text-acid transition"
                  >
                    Tester la connexion
                  </button>
                </div>
              </Field>
              {test && <StatusChip state={test.state}>{test.detail}</StatusChip>}
            </section>
          )}

          {/* AVANCÉ (hors scope — désactivé) */}
          <section className="rounded-xl border border-edge bg-deep/40 opacity-60">
            <div className="w-full flex items-center justify-between px-4 h-11">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Avancé</span>
              <div className="flex items-center gap-2">
                <SoonBadge />
                <IconChevron s={16} className="text-muted" />
              </div>
            </div>
            <div className="px-4 pb-4 text-[11px] text-muted border-t border-edge/60 pt-3">
              Température, max tokens et cache prompt arriveront dans un prochain cycle.
            </div>
          </section>
        </div>

        {/* footer */}
        <div className="shrink-0 flex flex-col gap-2 px-5 py-3 border-t border-edge bg-surface">
          {banner && (
            <div
              className={
                'flex items-center gap-2 text-[12px] px-3 py-2 rounded-lg border ' +
                (banner.kind === 'ok' ? 'text-acid bg-acid/10 border-acid/30' : 'text-amber bg-amber/10 border-amber/30')
              }
            >
              {banner.kind === 'ok' ? <IconCheck s={14} /> : <IconAlert s={14} />}
              {banner.text}
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted">Les modifications s'appliquent à la prochaine requête</span>
            <div className="flex gap-2">
              <button
                onClick={() => void load()}
                className="h-9 px-4 rounded-lg bg-deep border border-edge text-muted text-[13px] hover:text-txt transition"
              >
                Annuler
              </button>
              <button
                onClick={() => void save()}
                className="h-9 px-5 rounded-lg bg-acid text-deep text-[13px] font-semibold hover:brightness-110 transition"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
