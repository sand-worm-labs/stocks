// The repository's one style (../../.prettierrc.json), plus the sorting of Tailwind classes
const shared = require("../../.prettierrc.json");

module.exports = { ...shared, plugins: ["prettier-plugin-tailwindcss"] };
