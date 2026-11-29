/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0c0806',
        night: '#1b120c',
        oak: '#2a180f',
        wine: '#4a1420',
        violet: '#6366f1',
        arcane: '#6366f1',
        arcaneLight: '#a855f7',
        gold: '#d4af37',
        brass: '#aa771c',
        parchment: '#f4ebd8',
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'Cambria', 'serif'],
        body: ['"Crimson Pro"', 'Georgia', 'serif'],
      },
      boxShadow: {
        glow: '0 0 32px rgba(212, 175, 55, 0.42)',
        arcane: '0 0 32px rgba(168, 85, 247, 0.45)',
        card: '0 20px 45px rgba(0, 0, 0, 0.6)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(212, 175, 55, 0.45)' },
          '50%': { boxShadow: '0 0 0 12px rgba(212, 175, 55, 0)' },
        },
        'halo-pulse': {
          '0%, 100%': {
            boxShadow: '0 0 0 2px rgba(212,175,55,0.9), 0 0 14px 3px rgba(212,175,55,0.45)',
          },
          '50%': {
            boxShadow: '0 0 0 4px rgba(168,85,247,0.8), 0 0 28px 8px rgba(99,102,241,0.4)',
          },
        },
        'rune-spin': {
          from: { transform: 'translate(-50%, -50%) rotate(0deg)' },
          to: { transform: 'translate(-50%, -50%) rotate(360deg)' },
        },
        'candle-flicker': {
          '0%, 100%': { opacity: '0.24' },
          '45%': { opacity: '0.32' },
          '70%': { opacity: '0.2' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 240ms ease-out both',
        'slide-up': 'slide-up 320ms ease-out both',
        'pulse-glow': 'pulse-glow 2.2s ease-in-out infinite',
        'halo-pulse': 'halo-pulse 1.9s ease-in-out infinite',
        'rune-spin': 'rune-spin 90s linear infinite',
        'candle-flicker': 'candle-flicker 4s ease-in-out infinite',
        float: 'float 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
