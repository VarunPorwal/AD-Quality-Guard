module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FFFFFF", 100: "#FAFAF7", 200: "#ECECE6", 300: "#DCDCD4" },
        ink: { DEFAULT: "#1A1D23", soft: "#454B55", mute: "#6B7280", nav: "#1A1D23" },
        cloud: { 50: "#EEF0FF", 100: "#E0E3FF", 500: "#6366F1", 600: "#4F46E5", 700: "#4338CA" },
        mist: { 100: "#EDEEEC", 300: "#C9CCC8", 700: "#43484D" },
        gold: "#4F46E5",
        ok: { DEFAULT: "#15803D", bg: "#DCFCE7" },
        bad: { DEFAULT: "#B91C1C", bg: "#FEE2E2" },
        warn: { DEFAULT: "#92400E", bg: "#FEF3C7" },
      },
      fontFamily: {
        display: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        serif: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ['"Inter Variable"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: { soft: "0 1px 2px rgba(31,35,55,.06)", pop: "0 10px 30px -12px rgba(31,35,55,.25)" },
    },
  },
  plugins: [],
};
