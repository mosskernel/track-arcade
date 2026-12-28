import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const TS_FILES = ['**/*.ts', '**/*.tsx', '**/*.cts', '**/*.mts'];
const JS_FILES = ['**/*.js', '**/*.jsx', '**/*.cjs', '**/*.mjs'];

// The rule settings Nx's flat/typescript and flat/javascript presets applied on top of the recommended sets.
const NX_RULES = {
    '@typescript-eslint/explicit-member-accessibility': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/no-parameter-properties': 'off',
    '@typescript-eslint/no-non-null-assertion': 'warn',
    '@typescript-eslint/adjacent-overload-signatures': 'error',
    '@typescript-eslint/prefer-namespace-keyword': 'error',
    'no-empty-function': 'off',
    '@typescript-eslint/no-empty-function': 'error',
    '@typescript-eslint/no-inferrable-types': 'error',
    '@typescript-eslint/no-unused-vars': 'warn',
    '@typescript-eslint/no-empty-interface': 'error',
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-require-imports': 'off',
};

/** The base every project's ESLint config spreads. */
export default tseslint.config(
    {
        ignores: ['**/dist', '**/out-tsc', '**/vite.config.*.timestamp*'],
    },
    {
        files: [...TS_FILES, ...JS_FILES],
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        languageOptions: {
            parser: tseslint.parser,
            ecmaVersion: 2020,
            sourceType: 'module',
            globals: {
                ...globals.browser,
                ...globals.node,
            },
        },
        rules: NX_RULES,
    },
    {
        files: JS_FILES,
        rules: {
            '@typescript-eslint/no-var-requires': 'off',
        },
    },
    prettier,
    {
        files: [...TS_FILES, ...JS_FILES],
        rules: {
            // CODING_STANDARDS.md: braces everywhere, except a one-line guard clause.
            curly: ['error', 'multi-line'],
            // Each project is reached only through its public entry point, never by path.
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^(\\.\\./)+(apps|libs)/',
                            message: 'Import another project through its package name, not a relative path.',
                        },
                        {
                            regex: '^(\\.\\./)+(server|web|contracts)/src(/|$)',
                            message: 'Import another project through its package name, not a relative path.',
                        },
                        {
                            group: ['@track-arcade/contracts/*'],
                            message: "Import from '@track-arcade/contracts', not from a file inside it.",
                        },
                    ],
                },
            ],
        },
    },
);
