/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        indeed: {
          blue: '#2164f3',
          darkBlue: '#1a4fc4',
          green: '#0caa41',
          gray: '#f3f2f1',
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
