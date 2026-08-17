import type { Config } from 'tailwindcss';

// Configuration Tailwind de CONTEOPRO SAV : palette VERTE unifiée, dérivée du
// dégradé de la sidebar (#051D15 → #114232). Fond blanc, cartes bordées.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Hanken Grotesk', 'system-ui', 'sans-serif']
      },
      colors: {
        // Surface douce (survols, puces, champs) — quasi blanc, teinté vert.
        app: '#F3F7F4',
        ink: {
          DEFAULT: '#12211A',
          soft: '#3A463F',
          muted: '#697570'
        },
        border: {
          DEFAULT: '#E2E8E4',
          input: '#D5DED8',
          hairline: '#EDF1EE',
          head: '#E8EEEA'
        },
        // Échelle de verts (deep = primaire boutons/actifs, forest = survol).
        brand: {
          night: '#051D15',
          deep: '#0F4030',
          forest: '#0A2E22',
          mid: '#2E7D5B',
          pale: '#7FAE8C',
          sage: '#A8D5BA'
        },
        status: {
          successBg: '#E3F0E8',
          success: '#0F4030',
          progressBg: '#E7F2EC',
          progress: '#2E7D5B',
          pendingBg: '#FBF3DE',
          pending: '#9C7A16',
          dangerBg: '#F7E7E1',
          danger: '#B2543D',
          neutralBg: '#EEF1EF',
          neutral: '#697570'
        }
      },
      borderRadius: {
        xl2: '20px',
        xl3: '22px'
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' }
        },
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        toastIn: {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' }
        },
        modalIn: {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' }
        },
        overlayIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        }
      },
      animation: {
        shimmer: 'shimmer 1.4s ease-in-out infinite',
        fadeIn: 'fadeIn 0.28s ease-out',
        toastIn: 'toastIn 0.22s cubic-bezier(0.16,1,0.3,1)',
        modalIn: 'modalIn 0.18s cubic-bezier(0.16,1,0.3,1)',
        overlayIn: 'overlayIn 0.15s ease-out'
      }
    }
  },
  plugins: []
} satisfies Config;
