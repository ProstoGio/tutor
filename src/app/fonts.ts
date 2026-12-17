import { IBM_Plex_Sans, Noto_Sans_Georgian, Noto_Serif_Georgian, STIX_Two_Text } from 'next/font/google'

/* STIX Two Text — the serif physics journals typeset in; used for headlines and question text,
   where formulas, Greek letters and sub/superscripts must look right.
   IBM Plex Sans — the interface face. Noto Sans / Serif Georgian carry the Georgian interface:
   the sans pairs with Plex, the serif with STIX, so headings keep their character in both languages.
   Both are variable fonts, so every weight the interface uses (400–600) is real, not synthesised. */

export const stix = STIX_Two_Text({
  subsets: ['latin', 'greek'],
  variable: '--font-stix',
  display: 'swap',
})

export const plex = IBM_Plex_Sans({
  subsets: ['latin', 'greek'],
  weight: ['400', '500', '600'],
  variable: '--font-plex',
  display: 'swap',
})

export const georgian = Noto_Sans_Georgian({
  subsets: ['georgian'],
  variable: '--font-georgian',
  display: 'swap',
})

export const georgianSerif = Noto_Serif_Georgian({
  subsets: ['georgian'],
  variable: '--font-georgian-serif',
  display: 'swap',
  preload: false,
})
