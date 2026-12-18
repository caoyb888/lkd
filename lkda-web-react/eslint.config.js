// ESLint 9+ flat config（ESLint 10 已不支持 .eslintrc 与 --ext）
import tseslint from '@typescript-eslint/eslint-plugin'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'public/**'] },
  ...tseslint.configs['flat/recommended'],
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      // 只启用经典 Hooks 规则。react-hooks v7 的 recommended 里其余规则（refs、set-state-in-effect、
      // immutability、incompatible-library 等）是给 React Compiler 用的，本项目没有启用 Compiler。
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // 路由表导出懒加载组件、toast 只是转导出，不影响热更新
    files: ['src/routes/**', 'src/components/ui/toast.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
]
