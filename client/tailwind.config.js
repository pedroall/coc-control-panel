/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#090b10',
          900: '#10141f',
          850: '#161b2a',
          800: '#1d2438',
          700: '#2a3350'
        },
        gold: {
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706'
        },
        elixir: {
          400: '#e879f9',
          500: '#d946ef',
          600: '#a21caf'
        }
      }
    }
  },
  plugins: []
};
