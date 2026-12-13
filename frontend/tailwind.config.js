module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: "#FBFAF7", 100: "#F5F2EB", 200: "#ECE7DC", 300: "#DDD6C6" },
        ink: { DEFAULT: "#101B33", soft: "#3A4660", mute: "#6F778A" },
        cloud: { 50: "#EFF4FF", 100: "#E0EAFF", 500: "#4A72E8", 600: "#3A5FD0", 700: "#2E4CA8" },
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
