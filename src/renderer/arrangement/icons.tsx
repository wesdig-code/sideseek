// Glyphes spécifiques à la vue arrangement (timeline), portés depuis timeline.jsx.
// Les glyphes partagés (IconChevron, IconPlay…) viennent de ../components/icons.
import React from 'react';
import type { IconProps } from '../components/icons';

function Svg({ s = 18, w = 1.8, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

export const IconCursor = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3l6 16 2.2-6.5L19.7 10z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconPencil = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20l4-1 10-10-3-3L5 16z" />
    <path d="M14 6l3 3" />
  </Svg>
);
export const IconScissors = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="6" cy="6" r="2.6" />
    <circle cx="6" cy="18" r="2.6" />
    <path d="M8.2 7.6L20 18M8.2 16.4L20 6" />
  </Svg>
);
export const IconMagnet = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 4v7a6 6 0 0012 0V4" />
    <path d="M6 4h4M14 4h4M6 9h4" />
  </Svg>
);
export const IconLoop = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9a5 5 0 015-5h7M20 15a5 5 0 01-5 5H8" />
    <path d="M16 1l3 3-3 3M8 23l-3-3 3-3" />
  </Svg>
);
export const IconZoomIn = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M20 20l-4-4M10.5 8v5M8 10.5h5" />
  </Svg>
);
export const IconZoomOut = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M20 20l-4-4M8 10.5h5" />
  </Svg>
);
export const IconAddTrack = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="6" rx="1.5" />
    <path d="M3 16h10M16.5 13v6M13.5 16h6" />
  </Svg>
);
export const IconAuto = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 17c4 0 4-10 8-10s4 6 8 6" />
  </Svg>
);
// Retour au début (RTZ) : barre verticale + triangle vers la gauche (style transport ⏮).
export const IconToStart = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 5v14" />
    <path d="M19 6l-9 6 9 6z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconHand = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 12V5.5a1.5 1.5 0 013 0V11m0-.5V4.5a1.5 1.5 0 013 0V11m0-1V6a1.5 1.5 0 013 0v8a6 6 0 01-6 6h-1.2a5 5 0 01-3.8-1.8L6 16.3c-.8-1-.6-2 .4-2.6s1.9 0 2.6.9" />
  </Svg>
);
