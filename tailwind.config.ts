import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { wine: { 50: "#fbf5f6", 100: "#f5e8eb", 600: "#8b2941", 700: "#702035", 800: "#59192b" }, sand: "#f6f4f0" }, boxShadow: { card: "0 12px 38px rgba(50, 30, 30, .06)" } } },
  plugins: []
};
export default config;
