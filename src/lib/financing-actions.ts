'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { setInstallmentPaidRow } from './financing'
import { isPerson, todaySaoPaulo } from './financing-shared'
import type { ActionResult } from './types'

const IdSchema = z.number().int().positive()

/** paidBy: 'vi' ou 'gabi' marca como pago por essa pessoa; null volta para em aberto. */
export async function setInstallmentPaid(id: unknown, paidBy: unknown): Promise<ActionResult> {
  const pid = IdSchema.safeParse(id)
  if (!pid.success || !(paidBy === null || isPerson(paidBy))) return { ok: false, error: 'dados inválidos' }
  try {
    await setInstallmentPaidRow(pid.data, paidBy, todaySaoPaulo())
    revalidatePath('/financiamento')
    revalidatePath('/terreno')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
