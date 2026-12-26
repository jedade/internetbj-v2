// ESLint 10 + eslint-config-next 16 : configuration « flat » native (plus besoin de FlatCompat)
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
  {
    rules: {
      "react/no-unescaped-entities": "off",
      "@next/next/no-page-custom-font": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      // React 19 / Next 16 : conseil de performance, à traiter progressivement (21 occurrences en déc. 2026)
      "react-hooks/set-state-in-effect": "warn",
    },
  },
];

export default eslintConfig;
