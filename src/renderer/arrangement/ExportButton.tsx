import { useState } from 'react';
import { useSongStore } from './song-store';
import { useProjectStore } from '../store/project-store';
import { renderSongToWav, songHasContent } from '../audio/offline-render';

type ExportState =
  | { kind: 'idle' }
  | { kind: 'rendering' }
  | { kind: 'done'; path: string }
  | { kind: 'error'; msg: string };

const IconDownload = ({ s = 14 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

function fileSlug(name: string | undefined): string {
  const slug = (name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return slug || 'sideseek-morceau';
}

// Bouton « Exporter en audio » (issue #38) : rend le morceau courant hors ligne (Tone.Offline),
// encode en WAV et délègue l'écriture au main via dialogue « Enregistrer sous ». États visibles :
// désactivé sur morceau vide, « Rendu… » pendant, « Exporté » / « Échec export » ensuite.
export function ExportButton() {
  const song = useSongStore((s) => s.song);
  const projectName = useProjectStore((s) => s.currentProject?.name);
  const [state, setState] = useState<ExportState>({ kind: 'idle' });

  const hasContent = songHasContent(song);
  const busy = state.kind === 'rendering';

  const onClick = async () => {
    if (!hasContent || busy) return;
    setState({ kind: 'rendering' });
    try {
      const bytes = await renderSongToWav(song);
      const res = await window.sideseek.export.saveWav({ bytes, defaultName: `${fileSlug(projectName)}.wav` });
      if ('ok' in res) setState({ kind: 'done', path: res.path });
      else if ('canceled' in res) setState({ kind: 'idle' });
      else setState({ kind: 'error', msg: res.error });
    } catch (e) {
      setState({ kind: 'error', msg: e instanceof Error ? e.message : String(e) });
    }
  };

  const label =
    state.kind === 'rendering' ? 'Rendu…'
      : state.kind === 'done' ? 'Exporté'
        : state.kind === 'error' ? 'Échec export'
          : 'Exporter';

  const title =
    !hasContent ? 'Rien à exporter — compose d\'abord un morceau'
      : state.kind === 'done' ? `Exporté : ${state.path}`
        : state.kind === 'error' ? `Échec de l'export : ${state.msg}`
          : 'Exporter le morceau en fichier audio WAV';

  const tone =
    state.kind === 'error' ? 'text-[#ff5c7a] border-[#ff5c7a]/40'
      : state.kind === 'done' ? 'bg-acid/15 border-acid/40 text-acid'
        : 'bg-deep border-edge text-muted hover:text-txt hover:border-acid/40';

  return (
    <button
      onClick={onClick}
      disabled={!hasContent || busy}
      title={title}
      className={
        'flex items-center gap-1.5 h-8 px-2.5 rounded-md border transition font-mono text-[11px] ' +
        tone +
        (!hasContent ? ' opacity-40 cursor-not-allowed' : '')
      }
    >
      <IconDownload s={14} />
      <span>{label}</span>
    </button>
  );
}
