'use client'
import { useT } from '@/components/LangProvider'
import { motion } from 'motion/react'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** The "+" in the bottom-right corner of every admin page: opens the quiz builder.
 *  Hidden inside the builder itself. */
export function NewQuizButton() {
  const t = useT()
  const path = usePathname()
  if (path.startsWith('/admin/quizzes/')) return null
  return (
    <motion.div
      className="fab"
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.2 }}
    >
      <Link href="/admin/quizzes/new" className="fab__button" aria-label={t('Create a quiz')}>
        <Plus size={26} strokeWidth={2.4} aria-hidden="true" />
        <span className="fab__label">{t('New quiz')}</span>
      </Link>
    </motion.div>
  )
}
