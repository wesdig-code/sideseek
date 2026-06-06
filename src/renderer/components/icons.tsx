// Glyphes UI minimalistes (stroke currentColor), portés depuis components.jsx.

export interface IconProps {
  /** taille en px (width = height) */
  s?: number;
  /** épaisseur de trait */
  w?: number;
  className?: string;
}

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

export const IconPlay = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 4.5l13 7.5-13 7.5z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconStop = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconSearch = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-3.5-3.5" />
  </Svg>
);
export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const IconSend = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h13M12 5l7 7-7 7" />
  </Svg>
);
export const IconChevron = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);
export const IconLink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 12h6" />
    <path d="M10 8H8a4 4 0 100 8h2" />
    <path d="M14 8h2a4 4 0 110 8h-2" />
  </Svg>
);
export const IconPanelL = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16" />
  </Svg>
);
export const IconPanelR = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M15 4v16" />
  </Svg>
);
export const IconBolt = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 3L5 13h6l-1 8 8-10h-6z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconAlert = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 8v5M12 16.5v.5" />
    <circle cx="12" cy="12" r="9" />
  </Svg>
);
export const IconRefresh = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 0114-5.3L20 8M20 12a8 8 0 01-14 5.3L4 16" />
    <path d="M20 4v4h-4M4 20v-4h4" />
  </Svg>
);
export const IconClose = (p: IconProps) => (
  <Svg {...p} w={2}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="2.5" />
  </Svg>
);
export const IconCheck = (p: IconProps) => (
  <Svg {...p} w={2.6}>
    <path d="M5 12l5 5L20 6" />
  </Svg>
);
export const IconExt = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 5h5v5M19 5l-9 9M11 5H6a1 1 0 00-1 1v12a1 1 0 001 1h12a1 1 0 001-1v-5" />
  </Svg>
);
export const IconArrow = (p: IconProps) => (
  <Svg {...p} w={2}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const IconGear = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
  </Svg>
);
