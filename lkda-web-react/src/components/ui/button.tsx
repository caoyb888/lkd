import * as React from 'react'
import { cn } from '@/lib/utils'
import { Loader2 } from 'lucide-react'

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'link'
  size?: 'sm' | 'md' | 'lg' | 'icon'
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = 'primary', size = 'md', loading = false, children, disabled, ...props },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center whitespace-nowrap rounded-btn font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 ring-offset-[var(--bg)] disabled:opacity-50 disabled:pointer-events-none',
          {
            'bg-primary text-white hover:bg-primary-hover active:bg-primary-dark':
              variant === 'primary',
            'bg-[var(--surface)] border border-[var(--color-border-medium)] hover:bg-[var(--surface-2)] text-[var(--text)]':
              variant === 'outline',
            'bg-transparent hover:bg-[var(--color-bg-soft)] text-[var(--color-slate-title)]':
              variant === 'ghost',
            'bg-red-700 text-white hover:bg-red-800':
              variant === 'danger',
            'text-primary underline-offset-4 hover:underline bg-transparent':
              variant === 'link',
            'h-8 px-3 text-sm gap-1.5': size === 'sm',
            'h-10 px-4 text-sm gap-2': size === 'md',
            'h-12 px-6 text-base gap-2': size === 'lg',
            'h-10 w-10 p-0': size === 'icon',
          },
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="animate-spin" size={size === 'sm' ? 14 : 16} />}
        {children}
      </button>
    )
  }
)
Button.displayName = 'Button'

export { Button }
