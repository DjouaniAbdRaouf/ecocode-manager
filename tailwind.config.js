/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1A2F4A",
        "ink-2": "#244370",
        jade: "#213B5F",
        "jade-soft": "#E8EEF5",
        paper: "#F5F7FA",
        mist: "#DDE3EC",
        amber: "#5F4521",
        "amber-soft": "#F0EBE4",
        brick: "#C0453B",
        "brick-soft": "#FBEAEA",
        slate2: "#33404F",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(33,59,95,0.06), 0 4px 16px rgba(33,59,95,0.05)" },
    },
  },
  plugins: [],
};
