/** Driftwell design tokens. Every colour is a CSS variable (see globals.css) so the
 *  light theme (cream, navy, gold) and the dark theme share one set of class names. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: { 50: v("sand-50"), 100: v("sand-100"), 200: v("sand-200"), 300: v("sand-300") },
        beige: { 100: v("beige-100"), 200: v("beige-200"), 400: v("beige-400") },
        ink: { DEFAULT: v("ink"), soft: v("ink-soft"), mute: v("ink-mute"), nav: v("ink-nav") },
        navy: { DEFAULT: v("navy"), 700: v("navy-700"), 900: v("navy-900") },
        cloud: { 50: v("cloud-50"), 100: v("cloud-100"), 300: v("cloud-300"), 500: v("cloud-500"), 600: v("cloud-600"), 700: v("cloud-700") },
        mist: { 100: v("cloud-50"), 300: v("cloud-300"), 700: v("mist-700") },
        gold: { DEFAULT: v("gold"), light: v("gold-light"), bg: v("gold-bg") },
        ok: { DEFAULT: v("ok"), bg: v("ok-bg") },
        bad: { DEFAULT: v("bad"), bg: v("bad-bg") },
        warn: { DEFAULT: v("warn"), bg: v("warn-bg") },
        accent: { DEFAULT: v("accent"), hover: v("accent-hover"), tint: v("accent-tint") },
        link: v("link"),
        hero: v("hero"),
        onaccent: v("on-accent"),
      },
      fontFamily: {
        serif: ["var(--font-head)"],
        display: ["var(--font-head)"],
        sans: ["Mukta", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        soft: "var(--shadow-soft)",
        pop: "var(--shadow-pop)",
      },
    },
  },
  plugins: [],
};
