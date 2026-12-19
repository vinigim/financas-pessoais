'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { insertNetWorthItem, updateNetWorthItemRow, deleteNetWorthItemRow } from './patrimonio'
import { ASSET_GROUPS } from './patrimonio-shared'
import type { ActionResult } from './types'

const ItemSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do item'),
  group: z.enum(ASSET_GROUPS),
  value: z.number().min(0, 'O valor não pode ser negativo'),
  ownership: z.number().gt(0, 'A sua parte deve ser maior que zero').max(100, 'A sua parte vai até 100%'),
  notes: z.string().trim().nullable().transform((v) => (v ? v : null)),
})

const IdSchema = z.number().int().positive()

function fail(err: unknown): ActionResult {
  return { ok: false, error: err instanceof Error ? err.message : String(err) }
}

export async function createNetWorthItem(data: unknown): Promise<ActionResult> {
  const parsed = ItemSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message }
  try {
    await insertNetWorthItem(parsed.data)
    revalidatePath('/patrimonio')
    return { ok: true }
  } catch (err) {
    return fail(err)
  }
}

export async function updateNetWorthItem(id: unknown, data: unknown): Promise<ActionResult> {
  const pid = IdSchema.safeParse(id)
  const parsed = ItemSchema.safeParse(data)
  if (!pid.success) return { ok: false, error: 'id inválido' }
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message }
  try {
    await updateNetWorthItemRow(pid.data, parsed.data)
    revalidatePath('/patrimonio')
    return { ok: true }
  } catch (err) {
    return fail(err)
  }
}

export async function deleteNetWorthItem(id: unknown): Promise<ActionResult> {
  const pid = IdSchema.safeParse(id)
  if (!pid.success) return { ok: false, error: 'id inválido' }
  try {
    await deleteNetWorthItemRow(pid.data)
    revalidatePath('/patrimonio')
    return { ok: true }
  } catch (err) {
    return fail(err)
  }
}
