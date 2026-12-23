import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--paper)',
        'paper-2': 'var(--paper-2)',
        stone: 'var(--stone)',
        ink: 'var(--ink)',
        'ink-2': 'var(--ink-2)',
        'ink-3': 'var(--ink-3)',
        glow: 'var(--glow)',
        night: 'var(--night)',
      },
      fontFamily: {
        serif: ['Fraunces', '"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '2px',
      },
    },
  },
  plugins: [],
} satisfies Config;
