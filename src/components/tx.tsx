import type { ReactNode } from 'react'
import { Tx } from './LangProvider'

/** Plain text becomes translated text; anything else (elements, formulas, quiz content) is left alone.
 *  Shared UI pieces run their labels through this, so callers can keep writing English. */
export const tx = (node: ReactNode): ReactNode => (typeof node === 'string' && /[A-Za-z]/.test(node) ? <Tx>{node}</Tx> : node)
