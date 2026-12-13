module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FDFBF7", 100: "#FAF6EF", 200: "#EBEAE7", 300: "#D5D2CC" },
        ink: { DEFAULT: "#2B2F44", soft: "#4D526A", mute: "#7A7F93" },
        cloud: { 50: "#FBF4E3", 100: "#F4E6BF", 500: "#C79344", 600: "#B07F32", 700: "#8A6B2F" },
      mist: { 100: "#E4ECF2", 300: "#B8CBD8", 700: "#3E5A70" },
        ok: { DEFAULT: "#1E7A58", bg: "#E5F3EC" },
        bad: { DEFAULT: "#B2362E", bg: "#FAE9E7" },
        warn: { DEFAULT: "#8F6310", bg: "#FAF0D9" },
      },
      fontFamily: {
        display: ['"Iowan Old Style"', '"Palatino Linotype"', "Palatino", "Georgia", "serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
      },
      boxShadow: { soft: "0 1px 2px rgba(16,27,51,.04), 0 8px 24px -12px rgba(16,27,51,.10)" },
    },
  },
  plugins: [],
};
