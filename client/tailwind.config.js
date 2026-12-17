/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Readex Pro"', '"Cairo"', 'system-ui', 'sans-serif'],
        sans: ['"Cairo"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        desk: {
          blotter: '#ECE4D5',
          paper: '#FFFDF7',
          newsprint: '#F5EFE2',
          manila: '#E8D7B4',
          sticky: '#FEF08A',
          oak: '#5C3A21',
          oakLight: '#8B5A2B',
          ink: '#1C1917',
          muted: '#57534E',
        },
        stamp: {
          green: '#15803D',
          red: '#B91C1C',
          amber: '#B45309',
          blue: '#1D4ED8',
          ochre: '#B8860B',
        },
      },
    },
  },
  plugins: [],
};
