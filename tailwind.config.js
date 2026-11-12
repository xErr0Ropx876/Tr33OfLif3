/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}"
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        cream: "#FFFBEA",
        ink: "#1A1A1A",
        "pastel-pink": "#FFD1DC",
        "pastel-mint": "#C7F3D6",
        "pastel-lavender": "#E5DEFF",
        "pastel-peach": "#FFD8B8",
        "pastel-butter": "#FFE9A8",
        "hot-coral": "#FF6B6B",
        surface: "#FFFBEA",
        "surface-variant": "#FFE9A8"
      },
      fontFamily: {
        headline: ["Public Sans", "sans-serif"],
        display: ["Playfair Display", "serif"],
        mono: ["JetBrains Mono", "monospace"],
        body: ["Inter", "sans-serif"],
        label: ["Public Sans", "sans-serif"]
      },
      boxShadow: {
        'sticker': '3px 3px 0px 0px #1A1A1A',
        'sticker-sm': '2px 2px 0px 0px #1A1A1A',
        'sticker-lg': '5px 5px 0px 0px #1A1A1A'
      }
    }
  },
  plugins: []
};
