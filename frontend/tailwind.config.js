/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        craft: {
          bg: '#0A1424',
          surface: '#132239',
          surfaceHover: '#182B47',
          surfaceActive: '#1D3354',
          primary: '#648BCB',
          primaryHover: '#5377B4',
          primaryActive: '#4768A0',
          accent: '#D6B77A',
          accentHover: '#C7A663',
          mainText: '#F4F0E8',
          mutedText: '#A9B9D0',
          card: '#1C3150',
          cardHover: '#223B60',
          promptText: '#F0F5FC',
          'prompt-text': '#F0F5FC',
          highlight: '#9FC5FF',
          cardBorder: '#365477',
          input: '#132239',
          inputBorder: '#314966',
          inputBorderFocus: '#648BCB',
          borderSubtle: '#223854',
          danger: '#FB7185',
        }
      },
      fontFamily: {
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
        display: ['"DM Serif Display"', 'Georgia', 'serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Fira Code', 'monospace'],
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.25s ease-out forwards',
        'slide-up': 'slideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      }
    },
  },
  plugins: [],
}
