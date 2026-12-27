/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#ffffff',
      page: '#eef1f0',
      line: { DEFAULT: '#d0d8d4', strong: '#7f8d87' },
      ink: { DEFAULT: '#18211e', soft: '#4f5d57' },
      baize: { DEFAULT: '#17493b', deep: '#0f382d', tint: '#dce9e3', pale: '#b9d3c8' },
      stamp: { DEFAULT: '#a81f28', tint: '#fbe7e6' },
      // Paper colours. Each one means a document type and is never used as decoration.
      paper: {
        notice: '#ffe183',
        circular: '#b9dcf3',
        policy: '#c5e5b2',
        form: '#f9c1cf',
        schedule: '#ffcb9b',
        report: '#d6caf0',
        other: '#ffffff',
        void: '#d5dbd8',
      },
    },
    fontFamily: {
      sans: ['"Anek Latin Variable"', '"Anek Devanagari Variable"', 'system-ui', 'sans-serif'],
    },
    fontSize: {
      sm: ['0.875rem', '1.3rem'],
      base: ['1rem', '1.55rem'],
      lg: ['1.125rem', '1.55rem'],
      xl: ['1.375rem', '1.7rem'],
      '2xl': ['1.875rem', '2.15rem'],
      '3xl': ['2.625rem', '2.8rem'],
    },
    extend: {
      maxWidth: { prose: '68ch' },
      borderRadius: { DEFAULT: '6px', lg: '10px' },
    },
  },
  plugins: [],
};
