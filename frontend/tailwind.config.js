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
          bg: 'rgb(var(--craft-bg) / <alpha-value>)',
          surface: 'rgb(var(--craft-surface) / <alpha-value>)',
          surfaceHover: 'rgb(var(--craft-surface-hover) / <alpha-value>)',
          surfaceActive: 'rgb(var(--craft-surface-active) / <alpha-value>)',
          primary: 'rgb(var(--craft-primary) / <alpha-value>)',
          primaryHover: 'rgb(var(--craft-primary-hover) / <alpha-value>)',
          primaryActive: 'rgb(var(--craft-primary-active) / <alpha-value>)',
          accent: 'rgb(var(--craft-accent) / <alpha-value>)',
          accentHover: 'rgb(var(--craft-accent-hover) / <alpha-value>)',
          success: 'rgb(var(--craft-success) / <alpha-value>)',
          mainText: 'rgb(var(--craft-main-text) / <alpha-value>)',
          mutedText: 'rgb(var(--craft-muted-text) / <alpha-value>)',
          card: 'rgb(var(--craft-card) / <alpha-value>)',
          cardHover: 'rgb(var(--craft-card-hover) / <alpha-value>)',
          cardInset: 'rgb(var(--craft-card-inset) / <alpha-value>)',
          promptText: 'rgb(var(--craft-prompt-text) / <alpha-value>)',
          'prompt-text': 'rgb(var(--craft-prompt-text) / <alpha-value>)',
          highlight: 'rgb(var(--craft-highlight) / <alpha-value>)',
          cardBorder: 'rgb(var(--craft-card-border) / <alpha-value>)',
          input: 'rgb(var(--craft-input) / <alpha-value>)',
          inputBorder: 'rgb(var(--craft-input-border) / <alpha-value>)',
          inputBorderFocus: 'rgb(var(--craft-primary) / <alpha-value>)',
          borderSubtle: 'rgb(var(--craft-border-subtle) / <alpha-value>)',
          danger: 'rgb(var(--craft-danger) / <alpha-value>)',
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
