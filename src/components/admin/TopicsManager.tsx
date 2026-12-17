'use client'
import { useLang, useT } from '@/components/LangProvider'
import { ArchiveRestore, Archive, ArrowDown, ArrowUp, Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { archiveTopicAction, deleteTopicAction, moveTopicAction, saveSubtopicAction, saveTopicAction } from '@/app/admin/topics/actions'
import { plural } from '@/lib/activity'
import { GRADES, type Grade } from '@/lib/school-year'
import type { SubtopicRow, TopicKind, TopicRow } from '@/lib/server/topics-admin'
import { Button } from '../ui/Button'
import { ConfirmDialog, Dialog } from '../ui/Dialog'
import { useToast } from '../ui/Toast'

/** What the edit dialog is working on: a new or existing topic, or a subtopic of a topic. */
type Editing =
  | { kind: 'topic'; row: TopicRow | null }
  | { kind: 'subtopic'; topic: TopicRow; row: SubtopicRow | null }

/** The admin's topic tree: names in both languages, the grades each is taught in, order, archive and
 *  delete. Every change goes through a server action and is re-checked there. */
export function TopicsManager({ topics }: { topics: TopicRow[] }) {
  const t = useT()
  const lang = useLang()
  const toast = useToast()
  const router = useRouter()
  const [grade, setGrade] = useState<Grade | null>(null)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [editing, setEditing] = useState<Editing | null>(null)
  const [moving, setMoving] = useState<string | null>(null)

  const shown = grade === null ? topics : topics.filter((tp) => tp.grades.includes(grade))
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // The name in the interface language first, the other one under it.
  const names = (r: { name: string; nameKa: string }) => {
    const ka = r.nameKa || r.name
    return lang === 'ka' ? { main: ka, other: ka !== r.name ? r.name : '' } : { main: r.name, other: r.nameKa && r.nameKa !== r.name ? r.nameKa : '' }
  }

  async function move(kind: TopicKind, id: string, step: -1 | 1) {
    setMoving(`${id}:${step}`)
    const res = await moveTopicAction(kind, id, step)
    setMoving(null)
    if (!res.ok) return toast(t(res.error), 'error')
    router.refresh()
  }

  const moveButtons = (kind: TopicKind, id: string, index: number, count: number, label: string) =>
    grade === null && (
      <>
        <Button variant="ghost" size="sm" iconOnly disabled={index === 0 || moving !== null} aria-label={t('Move {name} up', { name: label })} onClick={() => move(kind, id, -1)}>
          <ArrowUp size={16} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="sm" iconOnly disabled={index === count - 1 || moving !== null} aria-label={t('Move {name} down', { name: label })} onClick={() => move(kind, id, 1)}>
          <ArrowDown size={16} aria-hidden="true" />
        </Button>
      </>
    )

  const gradeBadges = (gs: Grade[]) => (
    <span className="tpa__grades" aria-label={t('Grades {list}', { list: gs.join(', ') })}>
      {gs.map((g) => (
        <span key={g} className={grade === g ? 'badge badge--blue' : 'badge'}>
          {g}
        </span>
      ))}
    </span>
  )

  return (
    <div className="tpa">
      <div className="tpa__tools">
        <div className="years tpa__filter" role="group" aria-label={t('Filter by grade')}>
          {([null, ...GRADES] as (Grade | null)[]).map((g) => {
            const active = grade === g
            return (
              <button key={g ?? 'all'} type="button" className="years__option" aria-pressed={active} onClick={() => setGrade(g)}>
                {active && <motion.span layoutId="topic-grade-pill" className="years__pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} aria-hidden="true" />}
                <span className="years__label">{g === null ? t('All grades') : g}</span>
              </button>
            )
          })}
        </div>
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setEditing({ kind: 'topic', row: null })}>
          New topic
        </Button>
      </div>

      <p className="tpa__count" aria-live="polite">
        {grade === null ? plural(topics.length, 'topic', 'topics', lang) : t('{n} in grade {grade}', { n: plural(shown.length, 'topic', 'topics', lang), grade })}
        {grade === null && topics.length > 1 && <span className="tpa__hint"> · {t('Students see them in this order.')}</span>}
      </p>

      <ol className="tpa__list">
        {shown.map((tp, i) => {
          const n = names(tp)
          const isOpen = open.has(tp.id)
          const subs = grade === null ? tp.subtopics : tp.subtopics.filter((s) => s.grades.includes(grade))
          return (
            <li key={tp.id} className={tp.archived ? 'tpa__topic is-archived' : 'tpa__topic'}>
              <div className="tpa__row">
                <button type="button" className="tpa__open" aria-expanded={isOpen} aria-controls={`tpa-${tp.id}`} onClick={() => toggle(tp.id)}>
                  <ChevronDown size={18} className="tpa__chev" aria-hidden="true" />
                  <span className="tpa__names">
                    <span className="tpa__name">{n.main}</span>
                    {n.other && <span className="tpa__other">{n.other}</span>}
                    <span className="tpa__meta">
                      {plural(tp.subtopics.length, 'subtopic', 'subtopics', lang)}
                      {tp.quizCount > 0 && ` · ${plural(tp.quizCount, 'quiz', 'quizzes', lang)}`}
                    </span>
                  </span>
                </button>
                {gradeBadges(tp.grades)}
                {tp.archived && <span className="badge badge--amber">{t('Archived')}</span>}
                <span className="tpa__actions">
                  {moveButtons('topic', tp.id, i, shown.length, n.main)}
                  <Button variant="ghost" size="sm" iconOnly aria-label={t('Edit {name}', { name: n.main })} onClick={() => setEditing({ kind: 'topic', row: tp })}>
                    <Pencil size={16} aria-hidden="true" />
                  </Button>
                </span>
              </div>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`tpa-${tp.id}`}
                    className="tpa__body"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <ul className="tpa__subs">
                      {subs.length === 0 && <li className="tpa__empty">{grade === null ? t('No subtopics yet.') : t('No subtopics in grade {grade}.', { grade })}</li>}
                      {subs.map((s, j) => {
                        const sn = names(s)
                        return (
                          <li key={s.id} className={s.archived ? 'tpa__sub is-archived' : 'tpa__sub'}>
                            <span className="tpa__names">
                              <span className="tpa__name">{sn.main}</span>
                              {sn.other && <span className="tpa__other">{sn.other}</span>}
                              {s.quizCount > 0 && <span className="tpa__meta">{plural(s.quizCount, 'quiz', 'quizzes', lang)}</span>}
                            </span>
                            {gradeBadges(s.grades)}
                            {s.archived && <span className="badge badge--amber">{t('Archived')}</span>}
                            <span className="tpa__actions">
                              {moveButtons('subtopic', s.id, j, subs.length, sn.main)}
                              <Button variant="ghost" size="sm" iconOnly aria-label={t('Edit {name}', { name: sn.main })} onClick={() => setEditing({ kind: 'subtopic', topic: tp, row: s })}>
                                <Pencil size={16} aria-hidden="true" />
                              </Button>
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                    <Button variant="ghost" size="sm" icon={<Plus size={15} aria-hidden="true" />} onClick={() => setEditing({ kind: 'subtopic', topic: tp, row: null })}>
                      Add subtopic
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ol>

      {editing && (
        <TopicEditor
          key={`${editing.kind}:${editing.row?.id ?? 'new'}`}
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={(message, openTopic) => {
            setEditing(null)
            if (openTopic) setOpen((s) => new Set(s).add(openTopic))
            toast(message)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function TopicEditor({ editing, onClose, onSaved }: { editing: Editing; onClose: () => void; onSaved: (message: string, openTopic?: string) => void }) {
  const t = useT()
  const lang = useLang()
  const row = editing.row
  const allowed: readonly Grade[] = editing.kind === 'subtopic' ? editing.topic.grades : GRADES
  const [name, setName] = useState(row?.name ?? '')
  const [nameKa, setNameKa] = useState(row?.nameKa ?? '')
  const [grades, setGrades] = useState<Grade[]>(row?.grades ?? (editing.kind === 'subtopic' ? [...editing.topic.grades] : []))
  const [busy, setBusy] = useState<null | 'save' | 'archive' | 'delete'>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const isTopic = editing.kind === 'topic'
  const shownName = nameKa.trim() || name.trim()
  const title = row
    ? t(isTopic ? 'Edit topic' : 'Edit subtopic')
    : isTopic
      ? t('New topic')
      : t('New subtopic of {topic}', { topic: editing.kind === 'subtopic' ? editing.topic.nameKa || editing.topic.name : '' })

  async function save(e?: FormEvent) {
    e?.preventDefault()
    setBusy('save')
    setError(null)
    const input = { name, nameKa, grades }
    const res =
      editing.kind === 'topic'
        ? await saveTopicAction(row?.id ?? null, input)
        : await saveSubtopicAction(editing.topic.id, row?.id ?? null, input)
    setBusy(null)
    if (!res.ok) return setError(res.error)
    onSaved(row ? t('{name} is saved.', { name: shownName }) : t('{name} is added.', { name: shownName }), editing.kind === 'subtopic' ? editing.topic.id : undefined)
  }

  async function archive() {
    if (!row) return
    setBusy('archive')
    const res = await archiveTopicAction(editing.kind, row.id, !row.archived)
    setBusy(null)
    if (!res.ok) return setError(res.error)
    onSaved(row.archived ? t('{name} is back in use.', { name: shownName }) : t('{name} is archived.', { name: shownName }))
  }

  async function remove() {
    if (!row) return
    setBusy('delete')
    const res = await deleteTopicAction(editing.kind, row.id)
    setBusy(null)
    setConfirmDelete(false)
    if (!res.ok) return setError(res.error)
    onSaved(t('{name} was deleted.', { name: shownName }))
  }

  const subCount = row && 'subtopics' in row ? row.subtopics.length : 0

  return (
    <Dialog
      open
      onClose={onClose}
      locked={busy !== null}
      title={title}
      footer={
        <div className="tpa__foot">
          {row && (
            <span className="tpa__foot-side">
              <Button
                variant="ghost"
                size="sm"
                icon={row.archived ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
                loading={busy === 'archive'}
                disabled={busy !== null && busy !== 'archive'}
                onClick={archive}
              >
                {row.archived ? 'Restore' : 'Archive'}
              </Button>
              {row.quizCount === 0 && (
                <Button variant="ghost" size="sm" icon={<Trash2 size={15} aria-hidden="true" />} disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              )}
            </span>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            Cancel
          </Button>
          <Button variant="primary" icon={<Check size={16} aria-hidden="true" />} loading={busy === 'save'} loadingText="Saving…" disabled={busy !== null && busy !== 'save'} onClick={() => save()}>
            {row ? 'Save' : 'Add'}
          </Button>
        </div>
      }
    >
      <form className="tpa__form" onSubmit={save} noValidate>
        <label className="notes-field">
          <span className="notes-field__label">{t('Name in English')}</span>
          <input className="input" value={name} maxLength={80} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="notes-field">
          <span className="notes-field__label">{t('Name in Georgian')}</span>
          <input className="input" lang="ka" value={nameKa} maxLength={80} autoComplete="off" onChange={(e) => setNameKa(e.target.value)} />
          <span className="notes-field__hint">{t('Each language shows its own name. Fill in at least one; it’s used for both if the other is empty.')}</span>
        </label>

        <fieldset className="tpa__gradeset">
          <legend className="notes-field__label">{t('Taught in grades')}</legend>
          <div className="tpa__gradechips">
            {GRADES.map((g) => {
              const on = grades.includes(g)
              const off = !allowed.includes(g)
              return (
                <button
                  key={g}
                  type="button"
                  className="subchip"
                  aria-pressed={on}
                  disabled={off}
                  onClick={() => setGrades((gs) => (on ? gs.filter((x) => x !== g) : [...gs, g].sort((a, b) => a - b)))}
                >
                  {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                  {g}
                </button>
              )
            })}
          </div>
          <span className="notes-field__hint">
            {isTopic
              ? t('Removing a grade removes it from this topic’s subtopics too. Quizzes already made for that grade keep the topic.')
              : t('Only the grades its main topic is taught in can be chosen.')}
          </span>
        </fieldset>

        {row && row.quizCount > 0 && (
          <p className="notes-field__hint">
            {t('Used by {n}. Archive it to stop new quizzes using it; it can’t be deleted while quizzes use it.', {
              n: plural(row.quizCount, 'quiz', 'quizzes', lang),
            })}
          </p>
        )}
        {error && (
          <p className="tools-card__error" role="alert">
            {t(error)}
          </p>
        )}
        <button type="submit" hidden />
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title={t('Delete {name}?', { name: shownName })}
        confirmLabel="Delete"
        danger
        busy={busy === 'delete'}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      >
        {isTopic && subCount > 0
          ? t('The topic and its {n} subtopics are removed for good. No quiz uses them.', { n: subCount })
          : t('It’s removed for good. No quiz uses it.')}
      </ConfirmDialog>
    </Dialog>
  )
}
