'use client'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Archive, ArchiveRestore, ArrowLeft, Check, Send, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { archiveQuizAction, deleteQuizAction, saveQuizAction } from '@/app/admin/quizzes/actions'
import { emptyQuestion, isBlank, newId, type EditorQuestion, type EditorQuiz, type PublishIssue } from '@/lib/quiz-editor'
import { GRADES, type Grade } from '@/lib/school-year'
import type { QuizAdminStatus, Taxonomy } from '@/lib/server/admin-quizzes'
import { Button } from '../ui/Button'
import { ConfirmDialog, Dialog } from '../ui/Dialog'
import { useToast } from '../ui/Toast'
import { formulaErrors } from '../rich/RichText'
import { QuestionCard } from './QuestionCard'

const pill = { type: 'spring', stiffness: 420, damping: 34 } as const

/* Unsaved work kept on this device, so closing or reloading the tab loses nothing. */
interface Backup {
  quiz: EditorQuiz
  at: number
}
const BACKUP_DAYS = 14
const backupTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function readBackup(key: string): Backup | null {
  try {
    const b = JSON.parse(localStorage.getItem(key) ?? 'null') as Backup | null
    if (!b || typeof b.at !== 'number' || !Array.isArray(b.quiz?.questions)) return null
    if (Date.now() - b.at > BACKUP_DAYS * 864e5) {
      localStorage.removeItem(key)
      return null
    }
    return b
  } catch {
    return null
  }
}
function writeBackup(key: string, quiz: EditorQuiz) {
  try {
    localStorage.setItem(key, JSON.stringify({ quiz, at: Date.now() } satisfies Backup))
  } catch {
    /* storage full or blocked: nothing to do */
  }
}
function clearBackup(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export interface EditorMeta {
  id: string | null
  number: number | null
  status: QuizAdminStatus
  version: number
  unpublishedChanges: boolean
  attemptCount: number
}

/** Keeps exactly one untouched question at the end, so a new container appears as soon as the
 *  last one has content (the Google Forms feel the spec asks for). */
function withGhost(questions: EditorQuestion[]): EditorQuestion[] {
  const out = [...questions]
  // Never more than one empty card at the end (clearing a card in the middle keeps it in place).
  while (out.length >= 2 && isBlank(out[out.length - 1]) && isBlank(out[out.length - 2])) out.pop()
  const last = out[out.length - 1]
  return !last || !isBlank(last) ? [...out, emptyQuestion(last?.type ?? 'single')] : out
}

export function QuizEditor({ initial, meta: initialMeta, taxonomy }: { initial: EditorQuiz; meta: EditorMeta; taxonomy: Taxonomy }) {
  const router = useRouter()
  const toast = useToast()
  const [quiz, setQuiz] = useState<EditorQuiz>(() => ({ ...initial, questions: withGhost(initial.questions) }))
  const [meta, setMeta] = useState(initialMeta)
  const [dirty, setDirty] = useState(false)
  const [issues, setIssues] = useState<PublishIssue[]>([])
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null)
  const [busy, setBusy] = useState<null | 'save' | 'publish' | 'archive' | 'delete'>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  /** Where the tutor tried to go with unsaved changes; the leave dialog is open while set. */
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const backupKey = `tutor:quiz-backup:${initialMeta.id ?? 'new'}`
  const [, startTransition] = useTransition()

  const topics = useMemo(() => taxonomy.topics.filter((t) => !t.archived && quiz.grade !== null && t.grades.includes(quiz.grade)), [taxonomy, quiz.grade])
  const subtopics = useMemo(() => taxonomy.subtopics.filter((s) => s.topicId === quiz.topicId && !s.archived), [taxonomy, quiz.topicId])
  const real = quiz.questions.filter((q) => !isBlank(q))
  const totalPoints = real.reduce((n, q) => n + q.points, 0)

  const edit = useCallback((patch: Partial<EditorQuiz>) => {
    setQuiz((q) => ({ ...q, ...patch }))
    setDirty(true)
    setFieldError(null)
  }, [])

  const editQuestions = (fn: (qs: EditorQuestion[]) => EditorQuestion[]) => {
    setQuiz((q) => ({ ...q, questions: withGhost(fn(q.questions)) }))
    setDirty(true)
  }

  function chooseGrade(grade: Grade) {
    const keepTopic = taxonomy.topics.find((t) => t.id === quiz.topicId)?.grades.includes(grade)
    edit({ grade, ...(keepTopic ? {} : { topicId: '', subtopicIds: [] }) })
  }

  const save = useCallback(
    async (publish: boolean) => {
      if (publish) {
        const broken = quiz.questions
          .filter((q) => !isBlank(q))
          .filter((q) => [q.prompt, ...q.options.map((o) => o.text), q.guidance].some((t) => formulaErrors(t).length))
          .map((q) => ({ where: q.id, message: 'A formula in this question can’t be read. Fix it before publishing.' }))
        if (broken.length) {
          setIssues(broken)
          toast('Some formulas can’t be read. They’re marked in red.', 'error')
          return false
        }
      }
      setBusy(publish ? 'publish' : 'save')
      setIssues([])
      const payload = { ...quiz, questions: quiz.questions.filter((q) => !isBlank(q)) }
      const res = await saveQuizAction(meta.id, payload, publish)
      setBusy(null)
      if (!res.ok) {
        if (res.issues?.length) setIssues(res.issues)
        setFieldError({ field: res.field, message: res.error })
        toast(res.error, 'error')
        return false
      }
      const r = res.data
      setMeta((m) => ({ ...m, id: r.id, number: r.number, status: r.status, version: r.version, unpublishedChanges: !publish && r.status !== 'draft' }))
      setQuiz((q) => ({ ...q, number: r.number }))
      setDirty(false)
      if (meta.id === null) window.history.replaceState(null, '', `/admin/quizzes/${r.id}`)
      toast(publish ? `Quiz N${r.number} is published. Grade ${quiz.grade} students can see it now.` : `Draft of quiz N${r.number} saved.`)
      clearBackup(backupKey)
      startTransition(() => router.refresh())
      return true
    },
    [quiz, meta.id, toast, router, backupKey],
  )

  // Ctrl/Cmd+S saves the draft.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!busy) void save(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, save])

  // Leaving through any link on the page (back arrow, navbar…) with unsaved changes opens our own
  // dialog instead of the browser's. Closing or reloading the tab can only show the browser's
  // prompt, so instead the unsaved work is kept on this device and offered back on return.
  useEffect(() => {
    if (!dirty) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      const url = new URL(a.href, location.href)
      if (url.origin !== location.origin) return
      if (url.pathname === location.pathname && url.search === location.search) return // same page, e.g. #question links
      e.preventDefault()
      e.stopPropagation()
      setLeaveTo(url.pathname + url.search + url.hash)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [dirty])

  useEffect(() => {
    if (!dirty) return
    const t = setTimeout(() => writeBackup(backupKey, quiz), 600)
    return () => clearTimeout(t)
  }, [dirty, quiz, backupKey])

  // Offer back work that was left unsaved on this device (tab closed, reloaded, crashed).
  useEffect(() => {
    const b = readBackup(backupKey)
    // Reading localStorage can only happen after mount; one extra render is fine here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (b) setBackup(b)
  }, [backupKey])

  function leave(to: string) {
    setLeaveTo(null)
    setDirty(false)
    router.push(to)
  }

  async function saveAndLeave() {
    if (!leaveTo) return
    const to = leaveTo
    if (await save(false)) leave(to)
    else setLeaveTo(null)
  }

  async function archive(archived: boolean) {
    if (!meta.id) return
    setBusy('archive')
    const res = await archiveQuizAction(meta.id, archived)
    setBusy(null)
    if (!res.ok) return toast(res.error, 'error')
    setMeta((m) => ({ ...m, status: res.data }))
    toast(archived ? 'Quiz archived. Students no longer see it.' : res.data === 'published' ? 'Quiz restored. Students can see it again.' : 'Quiz restored as a draft.')
  }

  async function remove() {
    if (!meta.id) return
    setBusy('delete')
    const res = await deleteQuizAction(meta.id)
    setBusy(null)
    setConfirmDelete(false)
    if (!res.ok) return toast(res.error, 'error')
    setDirty(false)
    toast(`Quiz N${meta.number} deleted.`)
    router.replace('/admin/quizzes')
  }

  const settingsIssues = issues.filter((i) => i.where === 'settings')
  const questionIssue = (id: string) => issues.find((i) => i.where === id)?.message
  const statusLabel =
    meta.status === 'published' ? `Published · v${meta.version}` : meta.status === 'archived' ? 'Archived' : meta.id ? 'Draft' : 'New quiz'

  return (
    <div className="qe">
      <div className="qe__bar">
        <div className="container qe__bar-inner">
          <Link
            href="/admin/quizzes"
            className="qe__back"
            aria-label="Back to quizzes"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="qe__title">
            <h1 className="num">{meta.number ? `Quiz N${meta.number}` : 'New quiz'}</h1>
            <span className={`badge ${meta.status === 'published' ? 'badge--green' : ''}`}>{statusLabel}</span>
            <span className="qe__dirty" aria-live="polite">
              {dirty ? 'Unsaved changes' : meta.unpublishedChanges ? 'Draft differs from what students see' : meta.id ? 'All changes saved' : ''}
            </span>
          </div>
          <div className="qe__actions">
            <Button size="sm" onClick={() => save(false)} loading={busy === 'save'} loadingText="Saving…" disabled={busy !== null}>
              Save draft
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => save(true)}
              loading={busy === 'publish'}
              loadingText="Publishing…"
              disabled={busy !== null}
              icon={<Send size={16} aria-hidden="true" />}
            >
              {meta.status === 'published' ? 'Publish changes' : 'Publish'}
            </Button>
          </div>
        </div>
      </div>

      {backup && (
        <div className="container">
          <div className="qe-restore" role="status">
            <p>
              You left this quiz with unsaved changes on {backupTime.format(new Date(backup.at))}. They were kept on this device.
            </p>
            <div className="qe-restore__actions">
              <Button
                size="sm"
                onClick={() => {
                  clearBackup(backupKey)
                  setBackup(null)
                }}
              >
                Discard them
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setQuiz({ ...backup.quiz, questions: withGhost(backup.quiz.questions) })
                  setDirty(true)
                  setBackup(null)
                }}
              >
                Restore changes
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="container qe__body">
        <aside className="qe__settings glow-card" aria-label="Quiz settings">
          <h2 className="qe__h2">Settings</h2>

          <div className="field">
            <label className="field__label" htmlFor="qe-number">
              Quiz number
            </label>
            <input
              id="qe-number"
              className="input"
              type="number"
              min={1}
              placeholder="Next free number"
              value={quiz.number ?? ''}
              onChange={(e) => edit({ number: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null })}
              aria-invalid={fieldError?.field === 'number' || undefined}
            />
            <p className="field__hint">Unique across all grades. Leave empty to use the next free one.</p>
            {fieldError?.field === 'number' && <p className="field__error">{fieldError.message}</p>}
          </div>

          <div className="field">
            <p className="field__label" id="qe-grade">
              Grade
            </p>
            <div className="years qe__grades" role="radiogroup" aria-labelledby="qe-grade">
              {GRADES.map((g) => (
                <button key={g} type="button" role="radio" aria-checked={quiz.grade === g} className="years__option" onClick={() => chooseGrade(g)}>
                  {quiz.grade === g && <motion.span layoutId="qe-grade-pill" className="years__pill" transition={pill} aria-hidden="true" />}
                  <span className="years__label">{g}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="qe-duration">
              Duration
            </label>
            <div className="qe__inline">
              <input
                id="qe-duration"
                className="input"
                type="number"
                min={1}
                max={600}
                value={quiz.durationMin}
                onChange={(e) => edit({ durationMin: Math.min(600, Math.max(1, Math.round(Number(e.target.value) || 1))) })}
              />
              <span>minutes</span>
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="qe-topic">
              Main topic
            </label>
            <select
              id="qe-topic"
              className="select"
              value={quiz.topicId}
              disabled={quiz.grade === null}
              onChange={(e) => edit({ topicId: e.target.value, subtopicIds: [] })}
              aria-invalid={fieldError?.field === 'topicId' || undefined}
            >
              <option value="">{quiz.grade === null ? 'Choose a grade first' : 'Choose a topic…'}</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {fieldError?.field === 'topicId' && <p className="field__error">{fieldError.message}</p>}
          </div>

          <fieldset className="field qe__subs" disabled={!quiz.topicId}>
            <legend className="field__label">Subtopics</legend>
            {!quiz.topicId ? (
              <p className="field__hint">Choose a main topic to see its subtopics.</p>
            ) : (
              <div className="qe__chips">
                {subtopics.map((s) => {
                  const on = quiz.subtopicIds.includes(s.id)
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className="subchip"
                      aria-pressed={on}
                      onClick={() => edit({ subtopicIds: on ? quiz.subtopicIds.filter((x) => x !== s.id) : [...quiz.subtopicIds, s.id] })}
                    >
                      {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                      {s.name}
                    </button>
                  )
                })}
              </div>
            )}
            {fieldError?.field === 'subtopicIds' && <p className="field__error">{fieldError.message}</p>}
          </fieldset>

          <dl className="qe__summary">
            <div>
              <dt>Questions</dt>
              <dd className="num">{real.length}</dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd className="num">{totalPoints}</dd>
            </div>
          </dl>

          {meta.id && (
            <div className="qe__danger">
              {meta.status === 'archived' ? (
                <Button size="sm" variant="ghost" onClick={() => archive(false)} loading={busy === 'archive'} disabled={busy !== null} icon={<ArchiveRestore size={16} aria-hidden="true" />}>
                  Restore quiz
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => archive(true)} loading={busy === 'archive'} disabled={busy !== null} icon={<Archive size={16} aria-hidden="true" />}>
                  Archive quiz
                </Button>
              )}
              {meta.attemptCount === 0 ? (
                <Button size="sm" variant="ghost" className="qe__delete" onClick={() => setConfirmDelete(true)} disabled={busy !== null} icon={<Trash2 size={16} aria-hidden="true" />}>
                  Delete quiz
                </Button>
              ) : (
                <p className="field__hint">Students have attempted this quiz, so it can be archived but not deleted.</p>
              )}
            </div>
          )}
        </aside>

        <div className="qe__questions">
          {issues.length > 0 && (
            <div className="alert alert--error qe__issues" role="alert">
              <p>
                <strong>Fix these before publishing:</strong>
              </p>
              <ul>
                {settingsIssues.map((i) => (
                  <li key={i.message}>{i.message}</li>
                ))}
                {issues
                  .filter((i) => i.where !== 'settings')
                  .map((i) => (
                    <li key={`${i.where}-${i.message}`}>
                      <a href={`#q-${i.where}`}>Question {quiz.questions.findIndex((q) => q.id === i.where) + 1}</a>: {i.message}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <AnimatePresence initial={false} mode="popLayout">
            {quiz.questions.map((q, i) => {
              const ghost = i > 0 && i === quiz.questions.length - 1 && isBlank(q)
              return (
                <QuestionCard
                  key={q.id}
                  q={q}
                  index={i}
                  ghost={ghost}
                  first={i === 0}
                  last={i >= quiz.questions.length - 2}
                  issue={questionIssue(q.id)}
                  onChange={(next) => editQuestions((qs) => qs.map((x) => (x.id === q.id ? next : x)))}
                  onMove={(dir) =>
                    editQuestions((qs) => {
                      const a = [...qs]
                      const j = i + dir
                      if (j < 0 || j >= a.length) return a
                      ;[a[i], a[j]] = [a[j], a[i]]
                      return a
                    })
                  }
                  onDuplicate={() =>
                    editQuestions((qs) => {
                      const copy: EditorQuestion = { ...q, id: newId('q'), options: q.options.map((o) => ({ ...o, id: newId('o') })), accepted: [...q.accepted] }
                      return [...qs.slice(0, i + 1), copy, ...qs.slice(i + 1)]
                    })
                  }
                  onDelete={() => editQuestions((qs) => qs.filter((x) => x.id !== q.id))}
                />
              )
            })}
          </AnimatePresence>
        </div>
      </div>

      <Dialog
        open={leaveTo !== null}
        onClose={() => setLeaveTo(null)}
        title="Leave without saving?"
        locked={busy === 'save'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLeaveTo(null)} disabled={busy === 'save'}>
              Stay
            </Button>
            <Button
              variant="danger"
              disabled={busy === 'save'}
              onClick={() => {
                clearBackup(backupKey)
                if (leaveTo) leave(leaveTo)
              }}
            >
              Discard changes
            </Button>
            <Button variant="primary" onClick={saveAndLeave} loading={busy === 'save'} loadingText="Saving…">
              Save draft and leave
            </Button>
          </>
        }
      >
        <p>This quiz has changes that aren’t saved yet. Save them as a draft, or leave and lose them.</p>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete quiz N${meta.number}?`}
        confirmLabel="Delete quiz"
        danger
        busy={busy === 'delete'}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      >
        The quiz, its questions and every published version are removed for good. Its number becomes free again. This can’t be undone.
      </ConfirmDialog>
    </div>
  )
}
