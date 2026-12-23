/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FAF8F3',
        stone: '#F2EFE9',
        hairline: '#E2DDD2',
        ink: '#1E242D',
        muted: '#5A616D',
        navy: {
          DEFAULT: '#132238',
          hover: '#1C3252',
          soft: '#EDF1F6',
        },
        brass: {
          DEFAULT: '#9A7B3E',
          light: '#C9B07A',
          soft: '#F6F1E5',
        },
        forest: {
          DEFAULT: '#1E5B45',
          soft: '#EBF4F0',
        },
        oxblood: {
          DEFAULT: '#8A2C2C',
          soft: '#F9EDED',
        },
        amberink: {
          DEFAULT: '#8F5B12',
          soft: '#FBF3E4',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', '"Times New Roman"', 'serif'],
        sans: ['Inter', '"Noto Sans Devanagari"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
