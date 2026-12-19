import sql from './db'
import { getFinancing } from './financing'
import {
  sharedEquity,
  type AssetGroup,
  type NetWorthItem,
  type SharedInvestmentEquity,
} from './patrimonio-shared'

// Itens informados pelo Vi em 19/12/2026. Valores pelo custo, sem depreciação.
const SEED: { name: string; group: AssetGroup; value: number; ownership: number; notes: string | null }[] = [
  { name: 'FGTS', group: 'aplicacoes', value: 162000, ownership: 100, notes: null },
  { name: 'Previdência', group: 'aplicacoes', value: 192000, ownership: 100, notes: null },
  { name: 'Investimentos', group: 'aplicacoes', value: 35000, ownership: 100, notes: null },
  { name: 'Dinheiro em espécie', group: 'aplicacoes', value: 30000, ownership: 100, notes: null },
  { name: 'Conta corrente', group: 'aplicacoes', value: 20000, ownership: 100, notes: null },
  { name: 'Corolla', group: 'bens', value: 130000, ownership: 50, notes: null },
  { name: 'Moto', group: 'bens', value: 30000, ownership: 100, notes: null },
  { name: 'Saveiro', group: 'bens', value: 30000, ownership: 100, notes: null },
  { name: 'Empréstimo ao pai', group: 'receber', value: 80000, ownership: 100, notes: null },
]

let schemaReady: Promise<void> | null = null

export function ensurePatrimonioSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS net_worth_items (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          grp TEXT NOT NULL CHECK (grp IN ('aplicacoes','bens','receber','dividas')),
          value NUMERIC(14,2) NOT NULL CHECK (value >= 0),
          ownership NUMERIC(5,2) NOT NULL DEFAULT 100 CHECK (ownership > 0 AND ownership <= 100),
          notes TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `
      // Marca de carga inicial: os itens de 19/12 entram uma vez só. Se depois
      // todos forem excluídos, a lista fica vazia em vez de voltar sozinha.
      await sql`CREATE TABLE IF NOT EXISTS app_seeds (key TEXT PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT NOW())`
      const names = SEED.map((s) => s.name)
      const groups = SEED.map((s) => s.group)
      const values = SEED.map((s) => s.value)
      const owns = SEED.map((s) => s.ownership)
      const notes = SEED.map((s) => s.notes)
      await sql`
        WITH s AS (
          INSERT INTO app_seeds (key) VALUES ('patrimonio') ON CONFLICT (key) DO NOTHING RETURNING key
        )
        INSERT INTO net_worth_items (name, grp, value, ownership, notes, sort_order)
        SELECT i.name, i.grp, i.value, i.ownership, i.notes, i.ord
        FROM s, unnest(${names}::text[], ${groups}::text[], ${values}::numeric[], ${owns}::numeric[], ${notes}::text[])
          WITH ORDINALITY AS i(name, grp, value, ownership, notes, ord)
        ORDER BY i.ord
      `
    })().catch((err) => {
      schemaReady = null
      throw err
    })
  }
  return schemaReady
}

function toItem(r: Record<string, unknown>): NetWorthItem {
  return {
    id: Number(r.id),
    name: String(r.name),
    group: r.grp as AssetGroup,
    value: Number(r.value),
    ownership: Number(r.ownership),
    notes: r.notes === null ? null : String(r.notes),
  }
}

export async function listNetWorthItems(): Promise<NetWorthItem[]> {
  await ensurePatrimonioSchema()
  const rows = await sql`SELECT * FROM net_worth_items ORDER BY sort_order, id`
  return rows.map(toItem)
}

/** Sua parte no laser e no terreno, calculada a partir das abas deles. */
export async function listSharedInvestments(): Promise<SharedInvestmentEquity[]> {
  const result: SharedInvestmentEquity[] = []
  const laser = await getFinancing('laser')
  if (laser) {
    result.push(sharedEquity('laser', 'Laser', '/financiamento', laser.installments, laser.expenses))
  }
  const terreno = await getFinancing('terreno')
  if (terreno) {
    result.push(sharedEquity('terreno', 'Terreno', '/terreno', terreno.installments, terreno.expenses))
  }
  return result
}

export interface NetWorthItemInput {
  name: string
  group: AssetGroup
  value: number
  ownership: number
  notes: string | null
}

export async function insertNetWorthItem(i: NetWorthItemInput): Promise<void> {
  await ensurePatrimonioSchema()
  await sql`
    INSERT INTO net_worth_items (name, grp, value, ownership, notes, sort_order)
    VALUES (${i.name}, ${i.group}, ${i.value}, ${i.ownership}, ${i.notes},
            (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM net_worth_items))
  `
}

export async function updateNetWorthItemRow(id: number, i: NetWorthItemInput): Promise<void> {
  await ensurePatrimonioSchema()
  await sql`
    UPDATE net_worth_items
    SET name = ${i.name}, grp = ${i.group}, value = ${i.value}, ownership = ${i.ownership}, notes = ${i.notes}
    WHERE id = ${id}
  `
}

export async function deleteNetWorthItemRow(id: number): Promise<void> {
  await ensurePatrimonioSchema()
  await sql`DELETE FROM net_worth_items WHERE id = ${id}`
}
