module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FFFFFF", 100: "#F5F5F3", 200: "#E8E8E4", 300: "#D4D4CE" },
        ink: { DEFAULT: "#0A0B0C", soft: "#3D4147", mute: "#6E737A", nav: "#060708" },
        cloud: { 50: "#E6F7F1", 100: "#C5EEDF", 500: "#19B88F", 600: "#129674", 700: "#0E7A5F" },
        mist: { 100: "#EDEEEC", 300: "#C9CCC8", 700: "#43484D" },
        gold: "#19D3A3",
        ok: { DEFAULT: "#0E8F6E", bg: "#DDF3EA" },
        bad: { DEFAULT: "#A82E27", bg: "#F9E6E4" },
        warn: { DEFAULT: "#85590D", bg: "#F8EDD3" },
      },
      fontFamily: {
        display: ['"Inter Tight Variable"', '"Inter Variable"', "system-ui", "sans-serif"],
        serif: ['"Instrument Serif"', "Georgia", "serif"],
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: { soft: "0 1px 2px rgba(31,35,55,.06)", pop: "0 10px 30px -12px rgba(31,35,55,.25)" },
    },
  },
  plugins: [],
};
