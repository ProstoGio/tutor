'use client'
import { plural } from '@/lib/activity'
import { useLang, useT } from '@/components/LangProvider'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import Link from 'next/link'
import { Check, Clock, Equal, ListChecks, Plus, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { saveQuizOrderAction } from '@/app/admin/quizzes/actions'
import { useToast } from '@/components/ui/Toast'
import { findOrder, mergeOrder, orderKey, sortByOrder, type QuizOrder } from '@/lib/quizzes'
import { GRADES } from '@/lib/school-year'
import type { AdminQuizRow, Taxonomy } from '@/lib/server/admin-quizzes'

const pill = { type: 'spring', stiffness: 420, damping: 34 } as const
const STATUS = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
] as const

function StatusBadge({ q }: { q: AdminQuizRow }) {
  const t = useT()
  if (q.status === 'draft') return <span className="badge">{t('Draft')}</span>
  if (q.status === 'archived') return <span className="badge">{t('Archived')}</span>
  return (
    <span className="aq__badges">
      <span className="badge badge--green">{t('Published · v{n}', { n: q.version })}</span>
      {q.unpublishedChanges && <span className="badge badge--amber">{t('Unpublished changes')}</span>}
    </span>
  )
}

/** One quiz in the list. Only the ≡ handle starts a drag, so the row stays a normal link. */
function QuizItem({ q, onMove, onDragStart, onDragEnd }: { q: AdminQuizRow; onMove: (id: string, by: number | 'start' | 'end') => void; onDragStart: () => void; onDragEnd: () => void }) {
  const t = useT()
  const controls = useDragControls()
  const [lifted, setLifted] = useState(false)

  // Arrow keys on the handle move the quiz (Home/End: to the top or bottom). Stopped here so the
  // group's own keyboard handling doesn't also move focus.
  function onKey(e: KeyboardEvent<HTMLButtonElement>) {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'Home' ? 'start' : e.key === 'End' ? 'end' : null
    if (by === null) return
    e.preventDefault()
    e.stopPropagation()
    onMove(q.id, by)
  }

  return (
    <Reorder.Item
      value={q.id}
      className="aq__item"
      dragListener={false}
      dragControls={controls}
      tabIndex={-1}
      data-lifted={lifted || undefined}
      onDragStart={() => {
        setLifted(true)
        onDragStart()
      }}
      onDragEnd={() => {
        setLifted(false)
        onDragEnd()
      }}
      whileDrag={{ scale: 1.015, boxShadow: '0 18px 40px -12px rgb(var(--ink-rgb) / 0.28)', cursor: 'grabbing' }}
      transition={{ type: 'spring', stiffness: 520, damping: 40 }}
    >
      <button
        type="button"
        className="aq__handle"
        aria-label={t('Move {quiz}', { quiz: q.name })}
        aria-describedby="aq-order-hint"
        title={t('Drag to reorder')}
        onPointerDown={(e) => {
          e.preventDefault()
          controls.start(e)
        }}
        onKeyDown={onKey}
      >
        <Equal size={20} aria-hidden="true" />
      </button>
      <Link href={`/admin/quizzes/${q.id}`} className="roster__row aq__row" draggable={false}>
        <span className="person__text">
          <span className="person__name">{q.name}</span>
          <span className="person__meta">{q.grade ? t('Grade {n}', { n: q.grade }) : t('No grade yet')}</span>
        </span>
        <span className="aq__facts">
          <span>
            <ListChecks size={14} aria-hidden="true" /> {q.questionCount}
          </span>
          <span>
            <Clock size={14} aria-hidden="true" /> {t('{n} min', { n: q.durationMin })}
          </span>
        </span>
        <StatusBadge q={q} />
      </Link>
    </Reorder.Item>
  )
}

export function AdminQuizList({ quizzes, taxonomy, orders: savedOrders }: { quizzes: AdminQuizRow[]; taxonomy: Taxonomy; orders: QuizOrder[] }) {
  const t = useT()
  const lang = useLang()
  const toast = useToast()
  const [status, setStatus] = useState<(typeof STATUS)[number]['value']>('all')
  const [grade, setGrade] = useState<number | null>(null)
  const [topicId, setTopicId] = useState<string | null>(null)
  const [subIds, setSubIds] = useState<string[]>([])
  const [orders, setOrders] = useState(savedOrders)

  // Topic counts follow the grade filter, so the list on the left shows what's actually there.
  const inGrade = useMemo(() => quizzes.filter((q) => grade === null || q.grade === grade), [quizzes, grade])
  const topics = useMemo(
    () =>
      taxonomy.topics
        .filter((t) => !t.archived && (grade === null || t.grades.includes(grade)))
        .map((t) => ({ ...t, count: inGrade.filter((q) => q.topicId === t.id).length })),
    [taxonomy, grade, inGrade],
  )
  const topic = topics.find((t) => t.id === topicId) ?? null
  const subtopics = useMemo(
    () =>
      taxonomy.subtopics
        .filter((s) => s.topicId === topicId && !s.archived && (grade === null || s.grades.includes(grade)))
        .map((s) => ({ ...s, count: inGrade.filter((q) => q.subtopicIds.includes(s.id)).length })),
    [taxonomy, topicId, grade, inGrade],
  )
  // Every quiz of this filter in the saved order (status aside: drafts and published share one order).
  const full = useMemo(
    () =>
      sortByOrder(
        inGrade.filter((q) => (!topicId || q.topicId === topicId) && (!subIds.length || q.subtopicIds.some((s) => subIds.includes(s)))),
        findOrder(orders, grade, topicId, subIds),
      ),
    [inGrade, topicId, subIds, orders, grade],
  )
  const shown = useMemo(() => full.filter((q) => status === 'all' || q.status === status), [full, status])

  /* ---------- ordering: saved per filter, a moment after the last move ---------- */
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [undo, setUndo] = useState<{ key: string; order: QuizOrder } | null>(null)
  const dragging = useRef(false)
  const pending = useRef<QuizOrder | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const viewKey = orderKey(grade, topicId, subIds)

  const putOrder = (order: QuizOrder) =>
    setOrders((all) => [...all.filter((o) => orderKey(o.grade, o.topicId, o.subtopicIds) !== orderKey(order.grade, order.topicId, order.subtopicIds)), order])

  async function flush() {
    clearTimeout(timer.current)
    const order = pending.current
    if (!order || dragging.current) return
    pending.current = null
    setSaveState('saving')
    const res = await saveQuizOrderAction(order)
    if (res.ok) setSaveState('saved')
    else {
      setSaveState('idle')
      toast(t(res.error), 'error')
    }
  }
  const scheduleSave = (order: QuizOrder) => {
    pending.current = order
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 700)
  }
  // Leaving the page or changing the filter mid-wait still saves.
  useEffect(() => () => void flush(), [viewKey]) // eslint-disable-line react-hooks/exhaustive-deps

  function reorder(shownIds: string[]) {
    const before = full.map((q) => q.id)
    const ids = mergeOrder(before, shownIds)
    if (ids.every((id, i) => id === before[i])) return
    const base = { grade, topicId, subtopicIds: subIds }
    // Undo goes back to how this view looked before the latest run of moves (one drag, or arrow
    // presses close together): a run starts when nothing is waiting to be saved.
    if (!pending.current) setUndo({ key: viewKey, order: { ...base, ids: before } })
    putOrder({ ...base, ids })
    scheduleSave({ ...base, ids })
  }

  function move(id: string, by: number | 'start' | 'end') {
    const ids = shown.map((q) => q.id)
    const from = ids.indexOf(id)
    const to = by === 'start' ? 0 : by === 'end' ? ids.length - 1 : Math.min(ids.length - 1, Math.max(0, from + by))
    if (from < 0 || to === from) return
    ids.splice(to, 0, ...ids.splice(from, 1))
    reorder(ids)
  }

  function undoMove() {
    if (!undo || undo.key !== viewKey) return
    putOrder(undo.order)
    scheduleSave(undo.order)
    setUndo(null)
  }
  const filtered = status !== 'all' || grade !== null || topicId !== null

  function chooseGrade(g: number | null) {
    setGrade(g)
    // Keep the topic only if it is taught in the new grade.
    if (g !== null && topicId && !taxonomy.topics.find((t) => t.id === topicId)?.grades.includes(g)) {
      setTopicId(null)
      setSubIds([])
    }
  }

  return (
    <div className="qs__body">
      <aside className="qs__topics glow-card" aria-label={t('Topics')}>
        <p className="qs__aside-title">{t('Topics')}</p>
        <ul className="topic-list">
          {[{ id: null, name: 'All topics', count: inGrade.length }, ...topics].map((tp) => {
            const active = topicId === tp.id
            return (
              <li key={tp.id ?? 'all'}>
                <button
                  type="button"
                  className="topic-list__item"
                  aria-pressed={active}
                  data-empty={tp.count === 0 || undefined}
                  onClick={() => {
                    setTopicId(tp.id)
                    setSubIds([])
                  }}
                >
                  {active && <motion.span layoutId="aq-topic" className="topic-list__pill" transition={pill} aria-hidden="true" />}
                  <span className="topic-list__name">{t(tp.name)}</span>
                  <span className="topic-list__count num">{tp.count}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>

      <section className="qs__main roster" aria-label={t('Quiz list')}>
      <AnimatePresence initial={false} mode="popLayout">
        {topic && subtopics.length > 0 && (
          <motion.div
            key={topic.id}
            className="subs"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <p className="subs__title" id="aq-subs-title">
              {t('Subtopics of {topic}', { topic: t(topic.name) })} <span className="subs__hint">{t('choose one or more')}</span>
            </p>
            <div className="subs__list" role="group" aria-labelledby="aq-subs-title">
              {subtopics.map((s) => {
                const on = subIds.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="subchip"
                    aria-pressed={on}
                    data-empty={s.count === 0 || undefined}
                    onClick={() => setSubIds((ids) => (on ? ids.filter((x) => x !== s.id) : [...ids, s.id]))}
                  >
                    {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                    {t(s.name)}
                    <span className="subchip__count num">{s.count}</span>
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="roster__tools">
        <div className="years roster__grades" role="group" aria-label={t('Filter by status')}>
          {STATUS.map((s) => (
            <button key={s.value} type="button" className="years__option" aria-pressed={status === s.value} onClick={() => setStatus(s.value)}>
              {status === s.value && <motion.span layoutId="aq-status" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{t(s.label)}</span>
            </button>
          ))}
        </div>
        <div className="years roster__grades" role="group" aria-label={t('Filter by grade')}>
          {[null, ...GRADES].map((g) => (
            <button key={g ?? 'all'} type="button" className="years__option" aria-pressed={grade === g} onClick={() => chooseGrade(g)}>
              {grade === g && <motion.span layoutId="aq-grade" className="years__pill" transition={pill} aria-hidden="true" />}
              <span className="years__label">{g === null ? t('All grades') : g}</span>
            </button>
          ))}
        </div>
        <p className="qs__count" aria-live="polite">
          {plural(shown.length, 'quiz', 'quizzes', lang)}
          {filtered && (
            <button
              type="button"
              className="qs__clear"
              onClick={() => {
                setStatus('all')
                setGrade(null)
                setTopicId(null)
                setSubIds([])
              }}
            >
              <X size={14} aria-hidden="true" /> {t('Clear filters')}
            </button>
          )}
        </p>
      </div>

      {quizzes.length === 0 ? (
        <div className="admin-empty aq__empty">
          <p className="aq__empty-title">{t('No quizzes yet')}</p>
          <p>{t('Create the first one with the + button. It stays a draft until you publish it.')}</p>
          <Link href="/admin/quizzes/new" className="btn btn--primary">
            <Plus size={18} aria-hidden="true" /> {t('New quiz')}
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="admin-empty">{t('No quizzes match these filters.')}</div>
      ) : (
        <>
          <div className="aq__orderbar">
            <p id="aq-order-hint" className="aq__hint">
              {t('Drag ≡ to change the order, or focus it and use the arrow keys. Each filter keeps its own order; students see it too.')}
            </p>
            <AnimatePresence initial={false}>
              {saveState !== 'idle' && undo?.key === viewKey && (
                <motion.p
                  className="aq__saved"
                  aria-live="polite"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                >
                  {saveState === 'saving' ? t('Saving order…') : t('Order saved')}
                  {saveState === 'saved' && (
                    <button type="button" className="qs__clear" onClick={undoMove}>
                      <Undo2 size={14} aria-hidden="true" /> {t('Undo')}
                    </button>
                  )}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <Reorder.Group axis="y" values={shown.map((q) => q.id)} onReorder={reorder} className="roster__list aq__list">
            {shown.map((q) => (
              <QuizItem
                key={q.id}
                q={q}
                onMove={move}
                onDragStart={() => {
                  dragging.current = true
                }}
                onDragEnd={() => {
                  dragging.current = false
                  void flush()
                }}
              />
            ))}
          </Reorder.Group>
        </>
      )}
      </section>
    </div>
  )
}
