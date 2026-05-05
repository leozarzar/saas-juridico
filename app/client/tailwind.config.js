/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 50: '#f7f8fb', 100: '#eef0f6', 200: '#dbe0ec', 700: '#3a4358', 900: '#0f172a' },
        accent: { 500: '#6366f1', 600: '#4f46e5' },
        hot: '#ef4444',
        warm: '#f59e0b',
        cold: '#3b82f6',
      },
      animation: {
        'slide-in': 'slide-in 0.4s ease-out',
        'flash': 'flash 2s ease-out',
        'pulse-soft': 'pulse-soft 1.6s ease-in-out infinite',
      },
      keyframes: {
        'slide-in': {
          '0%': { transform: 'translateX(-12px)', opacity: 0 },
          '100%': { transform: 'translateX(0)', opacity: 1 },
        },
        'flash': {
          '0%': { backgroundColor: 'rgb(254 240 138)' },
          '100%': { backgroundColor: 'transparent' },
        },
        'pulse-soft': {
          '0%,100%': { opacity: 1 },
          '50%': { opacity: 0.4 },
        },
      },
    },
  },
  plugins: [],
};
