'use client'
import { useT } from '@/components/LangProvider'
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { uploadQuestionImageAction } from '@/app/admin/quizzes/actions'
import { shrinkImage, ShrinkError } from '@/lib/client/shrink-image'
import type { QuestionImage as Image } from '@/lib/schema'
import { QuestionImage } from '../rich/QuestionImage'
import { Button } from '../ui/Button'

/** Add, replace or remove the picture under a question. The picture is shrunk in the browser, then
 *  uploaded straight away; the question only keeps its id, size and description. */
export function QuestionImageField({ image, label, onChange }: { image: Image | null | undefined; label: string; onChange: (image: Image | null) => void }) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const altId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const { blob, w, h } = await shrinkImage(file)
      const form = new FormData()
      form.set('file', blob, 'picture')
      form.set('w', String(w))
      form.set('h', String(h))
      const res = await uploadQuestionImageAction(form)
      if (!res.ok) setError(res.error)
      else onChange({ ...res.data, alt: image?.alt ?? '' })
    } catch (e) {
      setError(e instanceof ShrinkError ? e.message : 'The picture didn’t upload. Check your connection and try again.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="qc__image">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        hidden
        onChange={(e) => pick(e.target.files?.[0])}
        aria-label={`${label}: ${t('picture')}`}
      />

      {image ? (
        <>
          <QuestionImage image={image} />
          <div className="qc__image-row">
            <label className="qc__image-alt" htmlFor={altId}>
              <span className="sr-only">{t('Describe the picture')}</span>
              <input
                id={altId}
                className="input"
                maxLength={300}
                placeholder={t('Describe the picture (for screen readers)')}
                value={image.alt}
                onChange={(e) => onChange({ ...image, alt: e.target.value })}
              />
            </label>
            <Button variant="ghost" size="sm" icon={<RefreshCw size={15} aria-hidden="true" />} onClick={() => input.current?.click()} loading={busy} loadingText="Uploading…">
              Replace
            </Button>
            <Button variant="ghost" size="sm" icon={<Trash2 size={15} aria-hidden="true" />} onClick={() => onChange(null)} disabled={busy}>
              Remove picture
            </Button>
          </div>
        </>
      ) : (
        <Button variant="ghost" size="sm" className="qc__image-add" icon={<ImagePlus size={16} aria-hidden="true" />} onClick={() => input.current?.click()} loading={busy} loadingText="Uploading…">
          Add picture
        </Button>
      )}

      {error && (
        <p className="qc__image-error" role="alert">
          {t(error)}
        </p>
      )}
    </div>
  )
}
