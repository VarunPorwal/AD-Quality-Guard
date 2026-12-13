module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FFFFFF", 100: "#F4F2EE", 200: "#E4E1DA", 300: "#CFCBC2" },
        ink: { DEFAULT: "#1F2337", soft: "#454A63", mute: "#757A8E", nav: "#2B2F44" },
        cloud: { 50: "#FBF4E3", 100: "#F4E6BF", 500: "#C79344", 600: "#B07F32", 700: "#8A6B2F" },
        mist: { 100: "#E4ECF2", 300: "#B8CBD8", 700: "#3E5A70" },
        gold: "#E0BE70",
        ok: { DEFAULT: "#17704F", bg: "#E1F1E9" },
        bad: { DEFAULT: "#A82E27", bg: "#F9E6E4" },
        warn: { DEFAULT: "#85590D", bg: "#F8EDD3" },
      },
      fontFamily: {
        display: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: { soft: "0 1px 2px rgba(31,35,55,.06)", pop: "0 10px 30px -12px rgba(31,35,55,.25)" },
    },
  },
  plugins: [],
};
