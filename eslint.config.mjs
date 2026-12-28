import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // Vendored browser builds are third-party code; never lint or reformat them.
    ignores: ['node_modules/**', 'vendor/**', 'public/vendor/**']
  },
  js.configs.recommended,
  {
    // Node-side modules: the companion bridge, the MCP server, scripts, training, and tests.
    files: ['*.mjs', 'scripts/**/*.mjs', 'training/**/*.mjs', 'test/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node }
    }
  },
  {
    // Browser-side modules loaded by the board page.
    files: ['public/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser }
    }
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  }
];
