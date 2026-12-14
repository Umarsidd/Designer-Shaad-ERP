import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        wine: {
          50: "#fbf5f6",
          100: "#f5e8eb",
          200: "#ebd1d7",
          600: "#8b2941",
          700: "#702035",
          800: "#59192b",
          900: "#42111f",
        },
        ivory: {
          50: "#fdfcf9",
          100: "#fbf8f3",
          200: "#f4ede2",
        },
        champagne: {
          50: "#fbf8ef",
          100: "#f5ecd7",
          200: "#e8cfa0",
          500: "#c9a24d",
          600: "#a88234",
          700: "#7d5e1e",
        },
        sand: "#f6f2ea",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 12px 38px rgba(59, 24, 34, 0.06)",
        gold: "0 8px 28px rgba(201, 162, 77, 0.22)",
      },
    },
  },
  plugins: [],
};

export default config;
