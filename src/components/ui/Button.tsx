import { tx } from '../tx'
import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

interface Common {
  variant?: Variant
  size?: Size
  block?: boolean
  icon?: ReactNode
  /** Square icon-only button. Requires aria-label. */
  iconOnly?: boolean
}

const cls = ({ variant = 'secondary', size = 'md', block, iconOnly }: Common, extra?: string) =>
  [
    'btn',
    variant !== 'secondary' && `btn--${variant}`,
    size !== 'md' && `btn--${size}`,
    block && 'btn--block',
    iconOnly && 'btn--icon',
    extra,
  ]
    .filter(Boolean)
    .join(' ')

type ButtonProps = Common & ComponentProps<'button'> & { loading?: boolean; loadingText?: string }

/** Stays enabled until the request starts; shows a spinner and an ellipsis label while busy. */
export function Button({ variant, size, block, icon, iconOnly, loading, loadingText, children, className, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cls({ variant, size, block, iconOnly }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon}
      {tx(loading && loadingText ? loadingText : children)}
    </button>
  )
}

type LinkProps = Common & ComponentProps<typeof Link>

export function ButtonLink({ variant, size, block, icon, iconOnly, children, className, ...rest }: LinkProps) {
  return (
    <Link className={cls({ variant, size, block, iconOnly }, className)} {...rest}>
      {icon}
      {tx(children)}
    </Link>
  )
}
