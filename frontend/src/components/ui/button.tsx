import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { forwardRef, useRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { cn, prefersReducedMotion } from '@/lib/utils'

const buttonVariants = cva(
  'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-[background,color,box-shadow,transform,border-color] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.98]',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-white shadow-[0_8px_24px_-10px_var(--primary)] hover:brightness-110 hover:shadow-[0_10px_30px_-8px_var(--primary)]',
        gradient:
          'text-white bg-[linear-gradient(110deg,var(--primary),color-mix(in_oklab,var(--primary)_60%,var(--cyan)))] shadow-[0_10px_30px_-12px_var(--primary)] hover:brightness-110',
        secondary: 'bg-card-2 text-fg border border-line hover:border-line-strong hover:bg-card',
        outline: 'border border-line-strong bg-transparent text-fg hover:bg-card-2',
        ghost: 'text-fg-2 hover:text-fg hover:bg-card-2',
        danger: 'bg-danger text-white hover:brightness-110 shadow-[0_8px_24px_-12px_var(--danger)]',
        link: 'text-primary underline-offset-4 hover:underline px-0',
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-lg',
        md: 'h-10 px-4',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'h-10 w-10',
        'icon-sm': 'h-8 w-8 rounded-lg',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  magnetic?: boolean
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, magnetic, loading, children, disabled, onMouseMove, onMouseLeave, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    const local = useRef<HTMLButtonElement | null>(null)
    const move = (e: MouseEvent<HTMLButtonElement>) => {
      onMouseMove?.(e)
      if (!magnetic || prefersReducedMotion() || !local.current) return
      const r = local.current.getBoundingClientRect()
      const x = (e.clientX - r.left - r.width / 2) * 0.18
      const y = (e.clientY - r.top - r.height / 2) * 0.25
      local.current.style.transform = `translate(${x}px, ${y}px)`
    }
    const leave = (e: MouseEvent<HTMLButtonElement>) => {
      onMouseLeave?.(e)
      if (local.current) local.current.style.transform = ''
    }
    return (
      <Comp
        ref={(n: HTMLButtonElement | null) => {
          local.current = n
          if (typeof ref === 'function') ref(n)
          else if (ref) ref.current = n
        }}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        onMouseMove={move}
        onMouseLeave={leave}
        {...props}
      >
        {asChild ? children : (
          <>
            {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    )
  },
)
Button.displayName = 'Button'
