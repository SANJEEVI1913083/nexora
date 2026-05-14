import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        surface2: "var(--surface2)",
        surface3: "var(--surface3)",
        txt: "var(--txt)",
        txt2: "var(--txt2)",
        muted: "var(--muted)",
        accent: {
          orange: "var(--orange)",
          purple: "var(--purple)",
          cyan: "var(--cyan)",
          gold: "var(--gold)",
          green: "var(--green)",
          pink: "var(--pink)",
          red: "var(--red)",
          yellow: "var(--yellow)",
        },
      },
      fontFamily: {
        display: [
          "var(--font-bebas-neue)",
          '"Bebas Neue"',
          "Impact",
          "sans-serif",
        ],
        sans: [
          "var(--font-rajdhani)",
          "Rajdhani",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "var(--font-share-tech-mono)",
          '"Share Tech Mono"',
          "ui-monospace",
          "monospace",
        ],
      },
      fontSize: {
        "timer-lg": ["3.5rem", { lineHeight: "1", letterSpacing: "0.02em" }],
      },
      letterSpacing: {
        display: "0.1875rem",
      },
      minHeight: {
        screen: "100dvh",
        touch: "44px",
      },
      minWidth: {
        touch: "44px",
      },
      boxShadow: {
        card: "0 4px 24px rgba(0, 0, 0, 0.35)",
        "card-hover":
          "0 8px 32px rgba(255, 107, 0, 0.15), 0 0 0 1px rgba(255, 107, 0, 0.12)",
        glow: "0 0 24px rgba(255, 107, 0, 0.35)",
        "glow-cyan": "0 0 24px rgba(0, 229, 255, 0.35)",
        "glow-purple": "0 0 24px rgba(123, 47, 190, 0.4)",
      },
      keyframes: {
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 rgba(255, 107, 0, 0.45)" },
          "70%": { boxShadow: "0 0 0 12px rgba(255, 107, 0, 0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(255, 107, 0, 0)" },
        },
      },
      animation: {
        "pulse-ring": "pulse-ring 2s ease-out infinite",
      },
      transitionDuration: {
        timer: "750ms",
      },
    },
  },
  plugins: [],
};

export default config;
