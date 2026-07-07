/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0F3D3E",
        "ink-2": "#14524F",
        jade: "#2D9D78",
        "jade-soft": "#E8F5EF",
        paper: "#F6FAF8",
        mist: "#E3EBEA",
        amber: "#D68A2B",
        "amber-soft": "#FDF2E2",
        brick: "#C0453B",
        "brick-soft": "#FBEAEA",
        slate2: "#33404F",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(15,61,62,0.06), 0 4px 16px rgba(15,61,62,0.05)" },
    },
  },
  plugins: [],
};
