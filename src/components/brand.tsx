import Link from 'next/link'

/** The mark: a projectile's parabola over a measured baseline, landing on one filled square —
 *  practice (the throw) becoming a day of progress (the square). */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="27" height="27" rx="7" fill="var(--ink)" />
      <path d="M5 21 C 8 6, 15 6, 18.5 16" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M5 22.5 H 23" stroke="#fff" strokeOpacity="0.35" strokeWidth="1" />
      <rect x="18" y="17.5" width="4.5" height="4.5" rx="1" fill="var(--act-2)" />
    </svg>
  )
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="Tutor home">
      <LogoMark />
      <span className="logo__word" translate="no">
        Tutor
      </span>
    </Link>
  )
}

/** The one avatar every student has. Not uploadable or customisable (by design). */
export function StudentAvatar({ size = 40, label }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ flex: 'none' }}
    >
      <circle cx="20" cy="20" r="20" fill="#E8EEF7" />
      <clipPath id="avatar-clip">
        <circle cx="20" cy="20" r="20" />
      </clipPath>
      <g clipPath="url(#avatar-clip)">
        <path d="M6 40c1.6-8 7.2-12 14-12s12.4 4 14 12z" fill="#1F4E8C" />
        <path d="M16.5 28.4 20 33l3.5-4.6" fill="#E8EEF7" />
        <circle cx="20" cy="17" r="7" fill="#1F4E8C" />
        <path d="M12.6 15.2c.8-4.6 4-7.2 7.4-7.2s6.6 2.6 7.4 7.2c-2.6-1.8-5-2.6-7.4-2.6s-4.8.8-7.4 2.6z" fill="#17202F" />
      </g>
    </svg>
  )
}
