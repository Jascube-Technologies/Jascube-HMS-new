/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: [
    './src/**/*.{ts,tsx}',
    './src/app/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)', 'serif'],
        body:    ['var(--font-body)', 'sans-serif'],
        mono:    ['var(--font-mono)', 'monospace'],
      },
      colors: {
        gold: {
          DEFAULT: '#c9a84c',
          50:  '#fdf9ed',
          100: '#f8edcc',
          200: '#f0d78a',
          300: '#e8c252',
          400: '#d4a843',
          500: '#c9a84c',
          600: '#a8832c',
          700: '#7f6020',
          800: '#5c4417',
          900: '#3a2b0e',
        },
        ink: {
          50:  '#f2f3f5',
          100: '#e0e2e8',
          200: '#bfc4ce',
          300: '#8f98a8',
          400: '#636e82',
          500: '#404b5c',
          600: '#2c3548',
          700: '#1e2736',
          800: '#141b27',
          900: '#0c111a',
          950: '#070c14',
        },
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        'gold-sm':  '0 0 0 1px rgba(201,168,76,0.2)',
        'gold':     '0 0 0 1px rgba(201,168,76,0.3), 0 4px 24px rgba(201,168,76,0.1)',
        'gold-lg':  '0 0 0 1px rgba(201,168,76,0.4), 0 8px 40px rgba(201,168,76,0.15)',
        'ink':      '0 4px 24px rgba(7,12,20,0.4)',
        'ink-lg':   '0 8px 48px rgba(7,12,20,0.6)',
      },
      backgroundImage: {
        'gold-gradient':  'linear-gradient(135deg, #c9a84c, #e8c252)',
        'ink-gradient':   'linear-gradient(180deg, #141b27, #0c111a)',
        'surface-noise':  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E\")",
      },
      animation: {
        'fade-in':         'fadeIn 0.4s ease forwards',
        'fade-up':         'fadeUp 0.5s ease forwards',
        'slide-in-right':  'slideInRight 0.35s ease forwards',
        'slide-in-left':   'slideInLeft 0.35s ease forwards',
        'scale-in':        'scaleIn 0.3s ease forwards',
        'pulse-gold':      'pulseGold 2s ease-in-out infinite',
        'shimmer':         'shimmer 1.8s ease-in-out infinite',
      },
      keyframes: {
        fadeIn:       { from: { opacity: 0 }, to: { opacity: 1 } },
        fadeUp:       { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        slideInRight: { from: { opacity: 0, transform: 'translateX(24px)' }, to: { opacity: 1, transform: 'translateX(0)' } },
        slideInLeft:  { from: { opacity: 0, transform: 'translateX(-24px)' }, to: { opacity: 1, transform: 'translateX(0)' } },
        scaleIn:      { from: { opacity: 0, transform: 'scale(0.95)' }, to: { opacity: 1, transform: 'scale(1)' } },
        pulseGold:    { '0%,100%': { boxShadow: '0 0 0 0 rgba(201,168,76,0.4)' }, '50%': { boxShadow: '0 0 0 8px rgba(201,168,76,0)' } },
        shimmer:      { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
    },
  },
  plugins: [],
};
