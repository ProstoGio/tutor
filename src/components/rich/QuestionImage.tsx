'use client'
import { useT } from '@/components/LangProvider'
import { Maximize2 } from 'lucide-react'
import { useState } from 'react'
import type { QuestionImage as Image } from '@/lib/schema'
import { Dialog } from '../ui/Dialog'
import './rich.css'

export const imageSrc = (id: string) => `/api/images/${id}`

/** A question's picture, under its text. The space is reserved from the saved pixel size, so the
 *  page doesn't jump when it loads. Click (or Enter) to see it full size. */
export function QuestionImage({ image, className }: { image: Image; className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <figure className={`qimg${className ? ` ${className}` : ''}`}>
      <button type="button" className="qimg__open" onClick={() => setOpen(true)} aria-label={image.alt ? t('Open picture: {alt}', { alt: image.alt }) : t('Open picture full size')}>
        {/* eslint-disable-next-line @next/next/no-img-element -- served by our own signed-in route; next/image would proxy it */}
        <img
          className="qimg__img"
          src={imageSrc(image.id)}
          width={image.w}
          height={image.h}
          alt={image.alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          style={{ aspectRatio: `${image.w} / ${image.h}` }}
        />
        <span className="qimg__zoom" aria-hidden="true">
          <Maximize2 size={15} />
        </span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={image.alt || t('Picture')} wide>
        {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
        <img className="qimg__full" src={imageSrc(image.id)} width={image.w} height={image.h} alt={image.alt} />
      </Dialog>
    </figure>
  )
}
