import animate from 'tailwindcss-animate'

/**
 * 灵动档案 · 静谧深靛（Calm Archive）
 * 颜色全部指向 src/index.css 的 CSS 变量；换客户皮肤只改那里的 --brand*。
 * 状态色直接用 Tailwind 默认色板（与设计稿色值一致）：
 *   已归档/通过  bg-emerald-50 text-emerald-800
 *   审批中/待办  bg-amber-50   text-amber-800
 *   逾期/预警    bg-red-50     text-red-800
 *   草稿/已销毁  bg-gray-100   text-gray-600
 *   借阅中      bg-primary-soft text-primary
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--brand-rgb) / <alpha-value>)',
          hover: 'rgb(var(--brand-hover-rgb) / <alpha-value>)',
          // 旧类名：light 曾用作“浅一点的主色文字”，dark 用作“深一点的主色”
          light: 'rgb(var(--brand-hover-rgb) / <alpha-value>)',
          dark: 'rgb(var(--brand-strong-rgb) / <alpha-value>)',
          soft: 'var(--brand-soft)',
        },
        canvas: 'var(--bg)',
        surface: 'var(--surface)',
        line: 'var(--line)',
        background: {
          main: 'var(--surface)',
          aside: 'var(--surface)',
          soft: 'var(--surface-2)',
        },
        // 合并进 Tailwind 的 slate 色阶（50..950 仍可用）
        slate: {
          title: 'var(--text)',
          body: 'var(--text-dim)',
          faint: 'var(--text-faint)',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"HarmonyOS Sans SC"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          'sans-serif',
        ],
      },
      borderRadius: {
        card: '12px',
        btn: '8px',
        control: '8px',
        tag: '999px',
      },
      boxShadow: {
        card: 'none',
        subtle: '0 1px 2px 0 rgba(16, 24, 40, 0.04)',
        drawer: '-4px 0 24px -4px rgba(16, 24, 40, 0.08)',
        pop: '0 8px 24px -6px rgba(16, 24, 40, 0.12)',
      },
    },
  },
  plugins: [animate],
}
