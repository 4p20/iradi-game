/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        obsidian: {
          canvas: '#09090B',
          surface: '#111114',
          elevated: '#18181B',
        },
        gold: {
          DEFAULT: '#E2B75B',
          light: '#F3D58D',
        },
      },
    },
  },
  plugins: [],
};
