/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      colors: {
        'brand-bg': '#f5f0e9',
        'brand-surface': '#FAF8F5',
        'brand-ink': '#111110',
        'brand-border': '#DDD9D4',
        'status-pendente': '#c9b86a',
        'status-andamento': '#6b87a8',
        'status-concluida': '#7c9e8a',
        'status-atrasada': '#b87272',
      },
    },
  },
  plugins: [],
};
