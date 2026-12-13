/** Driftwell design tokens. Warm cream page, navy bands, gold highlights, PT Serif headings + Mukta body. */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FFFFFF", 100: "#F1EEEA", 200: "#E5E3DF", 300: "#D5D2CC" },
        beige: { 100: "#F6EFE3", 200: "#EADCC4", 400: "#BCA584" },
        ink: { DEFAULT: "#333333", soft: "#4A4F5C", mute: "#596C7F", nav: "#0D0D0D" },
        navy: { DEFAULT: "#2B2F44", 700: "#22253A", 900: "#171A2B" },
        cloud: { 50: "#EEF2F6", 100: "#DCE5EC", 300: "#B8CBD8", 500: "#596C7F", 600: "#3C4660", 700: "#2B2F44" },
        mist: { 100: "#EEF2F6", 300: "#B8CBD8", 700: "#3E5A70" },
        gold: { DEFAULT: "#8F6C1A", light: "#E0BE70", bg: "#FBF3E1" },
        ok: { DEFAULT: "#2E7D4F", bg: "#E3F1E7" },
        bad: { DEFAULT: "#B03A2E", bg: "#F8E5E2" },
        warn: { DEFAULT: "#8F6C1A", bg: "#FBF0D6" },
      },
      fontFamily: {
        serif: ['"PT Serif"', "Georgia", "Cambria", "serif"],
        display: ['"PT Serif"', "Georgia", "serif"],
        sans: ["Mukta", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(43,47,68,.06), 0 4px 14px -6px rgba(43,47,68,.10)",
        pop: "0 18px 40px -18px rgba(43,47,68,.35)",
      },
    },
  },
  plugins: [],
};
