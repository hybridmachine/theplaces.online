import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

/** @param {number} max @returns {import('eslint').Linter.RuleEntry} */
const lines = max => ['error', { max, skipBlankLines: true, skipComments: true }];

// Keep existing large modules from growing while they are split by responsibility.
// Delete an entry when its file reaches the common limit.
const existingLimits = {
  'public/space/great-fork.ts': 860,
  'public/space/interior/index.ts': 610,
  'public/space/jigsaw/index.ts': 560,
  'public/space/oak-details.ts': 630,
  'public/space/oak-fittings.ts': 950,
  'public/space/oak-rooms.ts': 820,
  'public/space/ship/decks.ts': 740,
  'public/space/ship/joinery.ts': 590,
  'public/space/space-view.ts': 1340,
  'scripts/check-oak-browser.ts': 800,
  'scripts/check-space-browser.ts': 1880,
  'scripts/interior-painter/explorer-atlas.ts': 680,
  'scripts/space-painter/painter.ts': 530,
  'test/interior-furniture.test.ts': 2050,
  'test/interior.test.ts': 680,
  'test/jigsaw-boxes.test.ts': 570,
  'test/jigsaw-table.test.ts': 530,
  'test/oak-render.test.ts': 970,
  'test/sound.test.ts': 600,
  'test/space-scene.test.ts': 550,
  'test/space-view.test.ts': 1510,
};

export default defineConfig(
  globalIgnores(['dist/**', 'docs/api/**', 'public/assets/vendor/**']),
  {
    files: ['**/*.{ts,mts,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', {disallowTypeAnnotations: false}],
      '@typescript-eslint/no-this-alias': ['error', {allowedNames: ['view', 'node']}],
      'max-lines': lines(500)
    }
  },
  {
    files: ['**/*.{ts,mts}'],
    languageOptions: {parserOptions: {projectService: true}},
    rules: {
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-for-in-array': 'error'
    }
  },
  ...Object.entries(existingLimits).map(([file, max]) => ({
    files: [file],
    rules: {'max-lines': lines(max)}
  })),
  // Ambient browser globals must also be properties of Window.
  {files: ['**/*.d.ts'], rules: {'no-var': 'off'}},
  {
    files: ['shared/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*', '**/public/**', '**/src/**', 'three'] }],
      'no-restricted-globals': ['error', 'window', 'document']
    }
  }
);
