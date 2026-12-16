import { ImageResponse } from 'next/og'

/* Home-screen icon for iPhone/iPad (and Safari's tab icon fallback): the logo mark as a PNG.
   iOS rounds the corners itself, so the background fills the whole square. */
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#17202f' }}>
        <svg width="180" height="180" viewBox="0 0 28 28" fill="none">
          <path d="M5 21 C 8 6, 15 6, 18.5 16" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M5 22.5 H 23" stroke="#fff" strokeOpacity="0.35" strokeWidth="1" />
          <rect x="18" y="17.5" width="4.5" height="4.5" rx="1" fill="#5fb97a" />
        </svg>
      </div>
    ),
    size,
  )
}
