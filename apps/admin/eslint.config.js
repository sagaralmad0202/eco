import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

// A component that is used but neither imported nor defined only fails once its page is opened.
const missingComponents = {
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { name } = node.name
        if (node.name.type !== 'JSXIdentifier' || !/^[A-Z]/.test(name)) return
        let scope = context.sourceCode.getScope(node)
        while (scope && !scope.set.has(name)) scope = scope.upper
        if (!scope) context.report({ node, message: `${name} is not imported or defined.` })
      },
    }
  },
}

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: { eco: { rules: { 'missing-components': missingComponents } } },
    rules: {
      'eco/missing-components': 'error',
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^[A-Z_]' }],
    },
  },
])
