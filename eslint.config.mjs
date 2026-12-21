import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '.forge/**', 'coverage/**']
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Blueprint rule 9: never an empty catch.
      'no-empty': ['error', { allowEmptyCatch: false }]
    }
  },
  {
    // Blueprint rule 2: the engine imports nothing from Forge.
    files: ['packages/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@forge/*'] }]
    }
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly' }
    }
  }
);
