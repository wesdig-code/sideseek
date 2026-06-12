import React, { useState } from 'react';
import { useSongStore } from './song-store';
import { useUiStore } from '../store/ui-store';
import { Clip } from './Clip';
import { leadClipHeights, auxClipHeights } from './clip-wave';
import { LANES } from './lanes';
import { ROW_H } from './constants';
import { useBarW, currentBarW } from './useBarW';
import { snapToGrid } from './snap';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type DragKind = 'move' | 'resize-l' | 'resize-r';
interface Drag {
  kind: DragKind;
  index: number;
  origStart: number;
  origLen: number;
  deltaBars: number;
}

// Géométrie live (snappée à la mesure) d'un clip en cours de manipulation.
function liveGeom(d: Drag, songLen: number): { startBar: number; lengthBars: number } {
  if (d.kind === 'move') {
    return { startBar: clamp(d.origStart + d.deltaBars, 0, songLen - d.origLen), lengthBars: d.origLen };
  }
  if (d.kind === 'resize-r') {
    return { startBar: d.origStart, lengthBars: clamp(d.origLen + d.deltaBars, 1, songLen - d.origStart) };
  }
  // resize-l : le bord droit reste fixe, on bouge le bord gauche.
  const right = d.origStart + d.origLen;
  const start = clamp(d.origStart + d.deltaBars, 0, right - 1);
  return { startBar: start, lengthBars: right - start };
}

// Grille de mesures + surbrillance loop, commune à toutes les branches.
function LaneGrid({ bars, loop, barW }: { bars: number; loop: { start: number; end: number } | null; barW: number }) {
  return (
    <>
      {Array.from({ length: bars }).map((_, b) => (
        <div
          key={b}
          className="absolute top-0 bottom-0 border-r"
          style={{ left: (b + 1) * barW, width: 0, borderColor: (b + 1) % 4 === 0 ? '#2a2a3a' : '#1a1a26' }}
        ></div>
      ))}
      {loop && (
        <div
          className="absolute top-0 bottom-0 bg-acid/[0.035]"
          style={{ left: loop.start * barW, width: (loop.end - loop.start) * barW }}
        ></div>
      )}
    </>
  );
}

// Une piste posée sur la timeline : lignes de mesure + surbrillance loop + clips.
export function Lane({ meta }: { meta: (typeof LANES)[number] }) {
  const { ref, color } = meta;
  const bars = useSongStore((s) => s.song.lengthBars);
  const loop = useSongStore((s) => s.song.loop);
  const lanes = useSongStore((s) => s.song.lanes);
  const lead = useSongStore((s) => s.song.lead);
  const aux = useSongStore((s) => s.song.aux);
  const selected = useSongStore((s) => s.selectedClip);
  const selectClip = useSongStore((s) => s.selectClip);
  const addDefaultClip = useSongStore((s) => s.addDefaultClip);
  const openClipEditor = useSongStore((s) => s.openClipEditor);

  const barW = useBarW();
  const tool = useUiStore((s) => s.tool);
  const [drag, setDrag] = useState<Drag | null>(null);
  const isAux = typeof ref === 'object';

  // Démarre une manipulation (déplacement OU resize) : aperçu live qui suit la souris (snap mesure),
  // commit au relâchement via le store (clamp + anti-chevauchement). (#17 resize, #18 drag temps réel)
  const begin = (kind: DragKind, index: number, origStart: number, origLen: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    selectClip(ref, index);
    const startX = e.clientX;
    setDrag({ kind, index, origStart, origLen, deltaBars: 0 });
    const onMove = (ev: MouseEvent) => {
      const snap = useUiStore.getState().snapBars;
      const deltaBars = snapToGrid((ev.clientX - startX) / currentBarW(), snap);
      setDrag((prev) => (prev && prev.deltaBars !== deltaBars ? { ...prev, deltaBars } : prev));
    };
    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const snap = useUiStore.getState().snapBars;
      const deltaBars = snapToGrid((ev.clientX - startX) / currentBarW(), snap);
      const songLen = useSongStore.getState().song.lengthBars;
      const g = liveGeom({ kind, index, origStart, origLen, deltaBars }, songLen);
      if (kind === 'move') {
        if (g.startBar !== origStart) useSongStore.getState().moveClip(ref, index, g.startBar);
      } else if (g.startBar !== origStart || g.lengthBars !== origLen) {
        useSongStore.getState().resizeClip(ref, index, g.startBar, g.lengthBars);
      }
      setDrag(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Géométrie d'affichage d'un clip : live si c'est lui qu'on manipule, sinon sa valeur stockée.
  const geom = (index: number, c: { startBar: number; lengthBars: number }) =>
    drag && drag.index === index ? liveGeom(drag, bars) : { startBar: c.startBar, lengthBars: c.lengthBars };

  // Double-clic sur zone vide d'une lane aux → clip par défaut à la mesure cliquée.
  const onDoubleClick = (e: React.MouseEvent) => {
    if (!isAux) return; // drums/lead via « Envoyer la boucle »
    const rect = e.currentTarget.getBoundingClientRect();
    const bar = Math.floor((e.clientX - rect.left) / barW);
    addDefaultClip(ref, bar); // ref narrowed to { aux } by isAux guard
  };

  // Branchement tool : cut → split au clic, hand → ignore, select/draw → move drag.
  const onClipMouseDown = (i: number, c: { startBar: number; lengthBars: number }, e: React.MouseEvent) => {
    if (tool === 'hand') return;
    if (tool === 'cut') {
      e.preventDefault();
      e.stopPropagation();
      const clipRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      // Couper snappe toujours à la mesure (indépendant du snap d'édition), comme la région loop.
      const atBar = Math.round(c.startBar + (e.clientX - clipRect.left) / currentBarW());
      useSongStore.getState().splitClip(ref, i, atBar);
      return;
    }
    begin('move', i, c.startBar, c.lengthBars, e);
  };

  // Dessin d'un nouveau clip par drag sur le fond de la lane (outil draw).
  const onLaneMouseDown = (e: React.MouseEvent) => {
    if (tool !== 'draw' || e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const startBarRaw = (e.clientX - rect.left) / currentBarW();
    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mouseup', onUp);
      const snap = useUiStore.getState().snapBars;
      const endBarRaw = (ev.clientX - rect.left) / currentBarW();
      const a = Math.min(startBarRaw, endBarRaw);
      const b = Math.max(startBarRaw, endBarRaw);
      const start = snapToGrid(a, snap);
      const len = Math.max(1, snapToGrid(b - a, snap));
      useSongStore.getState().drawClip(ref, start, len);
    };
    window.addEventListener('mouseup', onUp);
  };

  if (isAux) {
    const lane = aux[ref.aux];
    // Défensif : un song migré/partiel pourrait ne pas avoir cette lane aux → rangée vide plutôt que crash.
    if (!lane)
      return (
        <div className="relative border-b border-edge" style={{ height: ROW_H }}>
          <LaneGrid bars={bars} loop={loop} barW={barW} />
        </div>
      );
    return (
      <div className="relative border-b border-edge" style={{ height: ROW_H }} onDoubleClick={onDoubleClick} onMouseDown={onLaneMouseDown}>
        <LaneGrid bars={bars} loop={loop} barW={barW} />
        {lane.clips.map((c, i) => (
          <Clip
            key={i}
            clip={{ ...c, ...geom(i, c) }}
            barW={barW}
            color={color}
            center={lane.kind !== 'rumble'}
            label={`${geom(i, c).lengthBars}m`}
            heights={auxClipHeights(lane.kind, c as { lengthBars: number; steps?: boolean[]; velocities?: number[] })}
            selected={!!selected && typeof selected.lane === 'object' && selected.lane.aux === ref.aux && selected.index === i}
            dragging={drag?.index === i}
            onMouseDown={(e) => onClipMouseDown(i, c, e)}
            onDoubleClick={() => openClipEditor(ref, i)}
            onResizeStart={(edge, e) => begin(edge === 'l' ? 'resize-l' : 'resize-r', i, c.startBar, c.lengthBars, e)}
          />
        ))}
      </div>
    );
  }

  const center = ref === 3 || ref === 'lead';

  return (
    <div className="relative border-b border-edge" style={{ height: ROW_H }} onDoubleClick={onDoubleClick} onMouseDown={onLaneMouseDown}>
      <LaneGrid bars={bars} loop={loop} barW={barW} />
      {ref === 'lead'
        ? (lead?.clips ?? []).map((c, i) => (
            <Clip
              key={i}
              clip={{ ...c, ...geom(i, c) }}
              barW={barW}
              color={color}
              center
              label={`${geom(i, c).lengthBars}m`}
              heights={leadClipHeights(c.notes, c.velocities)}
              selected={selected?.lane === 'lead' && selected.index === i}
              dragging={drag?.index === i}
              onMouseDown={(e) => onClipMouseDown(i, c, e)}
              onDoubleClick={() => openClipEditor(ref, i)}
              onResizeStart={(edge, e) => begin(edge === 'l' ? 'resize-l' : 'resize-r', i, c.startBar, c.lengthBars, e)}
            />
          ))
        : typeof ref === 'number'
          ? lanes[ref].clips.map((c, i) => (
              <Clip
                key={i}
                clip={{ ...c, ...geom(i, c) }}
                barW={barW}
                color={color}
                center={center}
                label={`${geom(i, c).lengthBars}m`}
                selected={selected?.lane === ref && selected.index === i}
                dragging={drag?.index === i}
                onMouseDown={(e) => onClipMouseDown(i, c, e)}
                onDoubleClick={() => openClipEditor(ref, i)}
                onResizeStart={(edge, e) => begin(edge === 'l' ? 'resize-l' : 'resize-r', i, c.startBar, c.lengthBars, e)}
              />
            ))
          : null}
    </div>
  );
}
