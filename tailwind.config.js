/** @type {import('tailwindcss').Config} */
// Palette + typographie reprises 1:1 des prototypes de design (claude.ai/design).
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        deep: '#0a0a0f',
        surface: '#14141d',
        elevated: '#1d1d2a',
        edge: '#2a2a3a',
        txt: '#e8e8f0',
        muted: '#8a8a9a',
        acid: '#00ff9d',
        magenta: '#ff2e6e',
        danger: '#ff5252',
        amber: '#f4c542',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
