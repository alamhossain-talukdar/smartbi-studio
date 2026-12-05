/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans Bengali', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef5fe', 100: '#cce3fd', 200: '#9dc8f7', 300: '#6aabf1', 400: '#338ced',
          500: '#257de0', 600: '#1b64be', 700: '#1757ac', 800: '#0f4a96', 900: '#0e3d7e',
        },
        ink: {
          50: '#f7f8fa', 100: '#eef0f4', 200: '#dfe3ea', 300: '#c5ccd8', 400: '#8f99ab',
          500: '#667085', 600: '#4b5565', 700: '#343c4a', 800: '#1f2631', 850: '#171d27', 900: '#11161e', 950: '#0b0f15',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.06)',
        pop: '0 12px 32px -8px rgba(16,24,40,.18)',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: { fadeIn: 'fadeIn .25s ease-out' },
    },
  },
  plugins: [],
};
