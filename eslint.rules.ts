import type { Linter } from 'eslint';

// shared by server/ and web/
export const rules: Linter.RulesRecord = {
  eqeqeq: 'error',
  camelcase: ['warn', { properties: 'never' }],
  complexity: ['warn', { max: 30 }],
  'no-warning-comments': 'warn',
  '@typescript-eslint/consistent-type-imports': 'error',
  '@typescript-eslint/restrict-template-expressions': [
    'error',
    { allowNumber: true },
  ],
  // `||` on strings deliberately treats '' as missing
  '@typescript-eslint/prefer-nullish-coalescing': [
    'error',
    { ignorePrimitives: { string: true } },
  ],
  '@typescript-eslint/no-confusing-void-expression': [
    'error',
    { ignoreArrowShorthand: true },
  ],
};
