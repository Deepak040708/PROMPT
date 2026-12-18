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
          // Deep Midnight Indigo: mental calm, focus, reduced eye strain
          bg: '#0B1020',
          // Elevated Slate-Indigo: gentle visual hierarchy & cognitive clarity
          surface: '#131A2E',
          surfaceHover: '#1A233D',
          surfaceActive: '#212D4D',
          // Cognitive Indigo-Violet: bridges analytical logic with creative insight
          primary: '#818CF8',
          primaryHover: '#6E7AF5',
          primaryActive: '#5D6AE8',
          // Warm Creativity Amber: optimism, spark, and high-value favorites
          accent: '#F2B866',
          accentHover: '#E5A44E',
          // Clarity Emerald: completion, readiness, and calm confidence
          success: '#34D399',
          // Warm Alabaster & Periwinkle Gray: low-glare reading comfort
          mainText: '#F5F3EE',
          mutedText: '#A4B0CB',
          card: '#19223B',
          cardHover: '#202B4A',
          cardInset: '#121A30',
          promptText: '#EDF2FF',
          'prompt-text': '#EDF2FF',
          highlight: '#B4C6FF',
          cardBorder: '#34436E',
          input: '#0F1526',
          inputBorder: '#2A3556',
          inputBorderFocus: '#818CF8',
          borderSubtle: '#1F2A46',
          // Calm Coral: clear caution for removals and errors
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
