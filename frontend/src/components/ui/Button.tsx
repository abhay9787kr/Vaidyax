import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
  children: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#104f59] text-white hover:bg-[#087f78] focus-visible:ring-[#f4a83b] disabled:bg-[#9bb6ba]',
  secondary:
    'bg-[#eef6f5] text-[#104f59] hover:bg-[#e1f2ef] focus-visible:ring-[#f4a83b] disabled:opacity-60',
  outline:
    'border border-[#e3e8ee] bg-white text-[#172534] hover:bg-[#f5f7fa] focus-visible:ring-[#f4a83b]',
  danger:
    'bg-[#c91f42] text-white hover:bg-[#a91836] focus-visible:ring-[#f4a83b] disabled:bg-[#e28fa0]',
  ghost: 'text-[#172534] hover:bg-[#f5f7fa] focus-visible:ring-[#f4a83b]',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-11 px-5 py-2.5 text-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : null}
      {children}
    </button>
  )
}
