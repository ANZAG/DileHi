import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "scripts/**",
      "supabase/functions/**",
      // types.ts erzeugt die Supabase-CLI (supabase gen types) – eine Korrektur
      // von Hand hielte bis zum nächsten Lauf.
      "src/integrations/supabase/**",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      "jsx-a11y": jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      // Statt any: JSON-Spalten über ausJson/alsJson,
      // Formularantworten über alsAntwort (lib/formularfelder.ts).
      "@typescript-eslint/no-explicit-any": "error",
      // Hard SEO/A11y errors
      "jsx-a11y/alt-text": ["error", { elements: ["img"] }],
      "jsx-a11y/iframe-has-title": "error",
      "jsx-a11y/html-has-lang": "error",
      // Jede Beschriftung ist mit ihrem Feld verknüpft (components/ui/feld.tsx);
      // Überschriften über Gruppen sind Gruppentitel (components/ui/label.tsx).
      "jsx-a11y/label-has-associated-control": ["error", {
        labelComponents: ["label", "Label"],
        labelAttributes: ["htmlFor"],
        controlComponents: ["input", "textarea", "select", "Input", "Textarea", "SelectTrigger", "Switch", "Checkbox"],
        assert: "either",
        depth: 5,
      }],
      "jsx-a11y/anchor-has-content": "warn",
    },
  },
  {
    // shadcn UI primitives — skip strict checks on generated headless components
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "jsx-a11y/label-has-associated-control": "off",
      "jsx-a11y/anchor-has-content": "off",
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    // ReactMarkdown renderers use spread props — anchor content comes from markdown source
    files: ["src/components/markdown/**/*.{ts,tsx}"],
    rules: {
      "jsx-a11y/anchor-has-content": "off",
    },
  },
  {
    // tailwind.config.ts uses CommonJS require() for plugin registration
    files: ["tailwind.config.ts"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
);
