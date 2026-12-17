'use client'
import { useT } from '@/components/LangProvider'
import { useEffect, useState } from 'react'
import { formatCountdown } from '@/lib/quizzes'

/* Server clock minus device clock, measured ONCE per page render (keyed by its serverNow).
   Measuring at each mount would be wrong: a timer opened a minute after the page loaded would
   treat the old serverNow as "now" and show a minute too much. */
const offsets = new Map<string, number>()
function clockOffset(serverNow: string): number {
  if (!offsets.has(serverNow)) offsets.set(serverNow, Date.parse(serverNow) - Date.now())
  return offsets.get(serverNow)!
}

/** Milliseconds left until a server deadline, corrected for a wrong device clock; ticks each second. */
export function useTimeLeft(deadline: string, serverNow: string): number {
  const [offset] = useState(() => clockOffset(serverNow))
  const [now, setNow] = useState(() => Date.now() + offset)
  const left = Date.parse(deadline) - now

  useEffect(() => {
    if (left <= 0) return
    const id = window.setInterval(() => setNow(Date.now() + offset), 1000)
    return () => window.clearInterval(id)
  }, [offset, left <= 0]) // eslint-disable-line react-hooks/exhaustive-deps -- restart only when it hits zero

  return left
}

/** Time left until a server deadline, corrected for a wrong device clock. */
export function Countdown({ deadline, serverNow, className }: { deadline: string; serverNow: string; className?: string }) {
  const t = useT()
  const left = useTimeLeft(deadline, serverNow)
  return (
    <span className={className} suppressHydrationWarning>
      {left > 0 ? t('{time} left', { time: formatCountdown(left) }) : t('Time’s up')}
    </span>
  )
}
