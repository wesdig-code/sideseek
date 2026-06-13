import { useState } from 'react';
import { useProjectStore } from '../store/project-store';
import { listProjects } from '../projects/client';
import { newProject, saveProject, openProject, removeProject } from '../projects/actions';
import type { ProjectMeta } from '../../shared/project-schema';
import { useDismissable } from '../hooks/useDismissable';
import { IconChevron } from './icons';

export function ProjectMenu() {
  const currentProject = useProjectStore((s) => s.currentProject);
  const isDirty = useProjectStore((s) => s.isDirty);
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [naming, setNaming] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const name = currentProject?.name ?? 'untitled';

  // Échap + clic-extérieur ferment le menu. Le ref englobe le bouton déclencheur
  // pour qu'un re-clic dessus reste un simple toggle (pas un clic-extérieur).
  const wrapRef = useDismissable<HTMLDivElement>({ enabled: open, onDismiss: () => setOpen(false) });

  const refresh = () => {
    listProjects()
      .then(setProjects)
      .catch(() => setProjects([]));
  };

  const toggle = () => {
    setOpen((v) => {
      const next = !v;
      if (next) {
        setError(null);
        setNaming(false);
        setNameInput('');
        refresh();
      }
      return next;
    });
  };

  const doSave = async () => {
    setError(null);
    if (currentProject) {
      const res = await saveProject();
      if ('error' in res) {
        setError(res.error);
        return;
      }
      setOpen(false);
    } else {
      setNaming(true);
    }
  };

  const submitName = async () => {
    const n = nameInput.trim();
    if (!n) return;
    const res = await saveProject(n);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    setNameInput('');
    setNaming(false);
    setOpen(false);
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        onClick={toggle}
        aria-label="Menu projet"
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-2 text-sm text-muted hover:text-txt transition"
      >
        {isDirty && (
          <span className="w-1.5 h-1.5 rounded-full bg-magenta" title="Modifications non sauvegardées" />
        )}
        <span className="text-txt/90 max-w-[160px] truncate">{name}</span>
        <IconChevron s={12} />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 w-64 rounded-lg bg-surface border border-edge shadow-xl z-50 p-1.5 text-[13px]">
          <button
            onClick={() => {
              newProject();
              setOpen(false);
            }}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Nouveau
          </button>
          <button
            onClick={() => void doSave()}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Sauver
          </button>
          <button
            onClick={() => {
              setNaming(true);
              setError(null);
            }}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Sauver sous…
          </button>

          {naming && (
            <div className="px-1.5 py-1.5 flex gap-1.5">
              <input
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitName();
                }}
                placeholder="Nom du projet…"
                aria-label="Nom du projet"
                className="flex-1 bg-deep border border-acid/40 rounded-md px-2 h-8 text-txt outline-none"
              />
              <button
                onClick={() => void submitName()}
                aria-label="Valider le nom"
                className="px-2.5 h-8 rounded-md bg-acid text-deep text-[12px] font-semibold hover:brightness-110 transition"
              >
                OK
              </button>
            </div>
          )}

          {error && <div className="px-2.5 py-1.5 text-[12px] text-danger/90">{error}</div>}

          <div className="my-1.5 h-px bg-edge" />
          <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-wide text-muted">Ouvrir</div>
          <div className="max-h-48 overflow-y-auto">
            {projects === null ? (
              <div className="px-2.5 py-1.5 text-muted text-[12px]">…</div>
            ) : projects.length === 0 ? (
              <div className="px-2.5 py-1.5 text-muted text-[12px]">Aucun projet sauvegardé.</div>
            ) : (
              projects.map((p) => (
                <div key={p.id} className="group flex items-center gap-1 rounded-md hover:bg-elevated transition">
                  <button
                    onClick={() => {
                      void openProject(p.id);
                      setOpen(false);
                    }}
                    className="flex-1 text-left px-2.5 h-8 text-txt/90 truncate"
                  >
                    {p.name}
                  </button>
                  <button
                    onClick={async () => {
                      const res = await removeProject(p.id);
                      if ('error' in res) {
                        setError(res.error);
                        return;
                      }
                      refresh();
                    }}
                    aria-label={`Supprimer ${p.name}`}
                    className="px-2 h-8 text-muted hover:text-danger transition"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
