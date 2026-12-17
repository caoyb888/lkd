import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * 灵动档案系统图标：档案盒 + 沿弧线飞入的文件页。
 * 与 public/logo.svg 保持一致；渐变 id 使用 useId 避免同页多实例冲突。
 */
export function BrandLogo({ size = 34, className }: { size?: number; className?: string }) {
  const gid = `brand-bg-${useId().replace(/:/g, '')}`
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
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0EA5A4" />
          <stop offset="1" stopColor="#3B4FD8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gid})`} />
      <path
        d="M10 26 C 18 14, 30 9, 48 9"
        fill="none"
        stroke="#FCD34D"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity=".9"
      />
      <g transform="rotate(-14 32 22)">
        <rect x="23" y="10" width="18" height="22" rx="2.5" fill="#FFF7D6" />
        <rect x="26.5" y="15" width="11" height="2.2" rx="1.1" fill="#F59E0B" />
        <rect x="26.5" y="20" width="8" height="2.2" rx="1.1" fill="#F59E0B" opacity=".7" />
      </g>
      <rect x="12" y="28" width="40" height="8" rx="2.5" fill="#FFFFFF" />
      <path d="M15 36h34v12a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5z" fill="#FFFFFF" fillOpacity=".92" />
      <rect x="26.5" y="41" width="11" height="3.6" rx="1.8" fill="#3B4FD8" />
    </svg>
  )
}

export default BrandLogo
