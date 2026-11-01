import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      "dist/**",
      "dist-desktop/**",
      "release/**",
      "build/**",
      "mobile-preview/**",
      "mobile-stitch-source/**",
      "node_modules/**",
      ".expo/**",
      ".tubevault-tools/**",
      ".tubevault-media/**",
      "babel.config.js",
      "app.json",
      "nativewind-env.d.ts",
      "src/app/**",
      "src/features/**",
      "src/hooks/**",
      "src/services/**",
      "src/store/**",
      "src/components/**"
    ]
  },
  {
    files: ["src/desktop/**/*.{ts,tsx}", "vite.config.ts"],
    languageOptions: {
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module"
      },
      globals: {
        window: "readonly",
        document: "readonly",
        URL: "readonly",
        HTMLAudioElement: "readonly"
      }
    }
  },
  {
    files: ["electron/**/*.cjs", "scripts/**/*.mjs", "server/**/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        require: "readonly",
        module: "readonly",
        __dirname: "readonly",
        setTimeout: "readonly",
        queueMicrotask: "readonly",
        fetch: "readonly"
      }
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off"
    }
  }
];
