'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { setInstallmentPaidRow } from './financing'
import { todaySaoPaulo } from './financing-shared'
import type { ActionResult } from './types'

const IdSchema = z.number().int().positive()

export async function setInstallmentPaid(id: unknown, paid: unknown): Promise<ActionResult> {
  const pid = IdSchema.safeParse(id)
  if (!pid.success || typeof paid !== 'boolean') return { ok: false, error: 'dados inválidos' }
  try {
    await setInstallmentPaidRow(pid.data, paid, paid ? todaySaoPaulo() : null)
    revalidatePath('/financiamento')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
