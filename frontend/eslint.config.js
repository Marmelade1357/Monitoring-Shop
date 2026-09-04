import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // src/components/ui + use-mobile: von shadcn generiert, nicht unser Stil.
  // src/legacy: Alt-Code, wird phasenweise ersetzt und dann gelöscht.
  { ignores: ["dist", "node_modules", "src/components/ui/**", "src/hooks/use-mobile.ts", "src/legacy/**"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  {
    // Hooks/Provider-Dateien exportieren bewusst Hooks neben Komponenten.
    files: ["src/hooks/**", "src/router.tsx", "src/features/**/use-*.ts?(x)", "src/components/shared/**"],
    rules: { "react-refresh/only-export-components": "off" },
  }
);
