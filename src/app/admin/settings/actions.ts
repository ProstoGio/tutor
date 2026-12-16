'use server'
import { calendarSettingsSchema, type ActionResult } from '@/lib/schema'
import { saveCalendarSettings } from '@/lib/server/admin'
import { logError } from '@/lib/server/http'
import { AuthError, requireAdmin } from '@/lib/server/session'

/** Server Action: only the admin may call it; input is re-validated here whatever the form sent. */
export async function updateCalendarSettings(input: unknown): Promise<ActionResult> {
  try {
    const session = await requireAdmin()
    const parsed = calendarSettingsSchema.safeParse(input)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      return { ok: false, error: issue.message, field: String(issue.path[0] ?? '') }
    }
    await saveCalendarSettings(parsed.data, session.email)
    return { ok: true, data: null }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again as the admin.' }
    logError('settings: save failed', error)
    return { ok: false, error: 'The settings weren’t saved. Try again in a moment.' }
  }
}
