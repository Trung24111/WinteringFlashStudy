/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        admin: {
          sidebar: '#0F172A',
          surface: '#F1F5F9',
          accent: '#2563EB',
        },
        user: {
          surface: '#F8FAFC',
          accent: '#2563EB',
          ink: '#1E293B',
        },
      },
    },
  },
  plugins: [],
};
