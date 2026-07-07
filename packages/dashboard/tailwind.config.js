/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      colors: {
        morv: {
          bg: '#0a0a0a',
          card: '#111111',
          panel: '#0d0d0d',
          border: '#2a2a2a',
          muted: '#888888',
          dim: '#666666',
          subtle: '#aaaaaa',
          orange: '#ff6b2c',
          'orange-dim': '#cc5520',
          accent: '#ffb020',
          lime: '#d4ff00',
        },
      },
      animation: {
        'belt-scroll': 'belt-scroll 32s linear infinite',
        'orb-pulse': 'orb-pulse 4s ease-in-out infinite',
      },
      keyframes: {
        'belt-scroll': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'orb-pulse': {
          '0%, 100%': { opacity: '0.7', transform: 'translateX(-50%) scale(1)' },
          '50%': { opacity: '1', transform: 'translateX(-50%) scale(1.08)' },
        },
      },
    },
  },
  plugins: [],
};
