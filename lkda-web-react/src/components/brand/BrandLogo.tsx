import { cn } from '@/lib/utils'

/**
 * 灵动档案系统图标：静谧深靛底 + 白色档案盒 + 斜插的文件页。
 * 纯色、无渐变；与 public/logo.svg、favicon.svg 保持一致（改图标三处一起改，
 * 并在测试机上重新生成 icon-192/512、icon-maskable-512、apple-touch-icon）。
 */
export function BrandLogo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="灵动档案系统"
      className={cn('flex-shrink-0', className)}
    >
      <rect width="64" height="64" rx="14" fill="var(--brand)" />
      <g transform="rotate(-10 32 22)">
        <rect x="23" y="10" width="18" height="22" rx="2.5" fill="#A9BDD6" />
        <rect x="26.5" y="15" width="11" height="2.2" rx="1.1" fill="var(--brand)" />
        <rect x="26.5" y="20" width="7.5" height="2.2" rx="1.1" fill="var(--brand)" opacity=".6" />
      </g>
      <rect x="12" y="28" width="40" height="8" rx="2.5" fill="#FFFFFF" />
      <path d="M15 36h34v12a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5z" fill="#FFFFFF" fillOpacity=".9" />
      <rect x="26.5" y="41" width="11" height="3.6" rx="1.8" fill="var(--brand)" />
    </svg>
  )
}

export default BrandLogo
