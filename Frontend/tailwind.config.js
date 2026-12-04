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
        '[hidden: stored credential]-bg': '#f5f0e9',
        '[hidden: stored credential]-surface': '#FAF8F5',
        '[hidden: stored credential]-ink': '#111110',
        '[hidden: stored credential]-border': '#DDD9D4',
        'status-pendente': '#c9b86a',
        'status-andamento': '#6b87a8',
        'status-concluida': '#7c9e8a',
        'status-atrasada': '#b87272',
      },
    },
  },
  plugins: [],
};
