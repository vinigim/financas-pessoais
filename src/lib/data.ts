import sql from './db'
import type { MonthBlock, MonthSummary, ExpenseEntry, ExpenseHistoryEntry } from './types'

export async function initSchema(): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS months (
      id SERIAL PRIMARY KEY,
      label TEXT NOT NULL,
      position INTEGER NOT NULL,
      initial_valor_a_pagar NUMERIC(12,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS months_position_idx ON months(position)`
  await sql`
    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      value NUMERIC(12,2) NOT NULL DEFAULT 0,
      formula_string TEXT,
      position INTEGER NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `
}

// Cópias pontuais de lançamentos pedidas pelo Vi, cada uma roda uma vez só
// (marcada em app_seeds). O app não tem acesso manual ao banco, então ficam aqui.
let acertoSeedsReady: Promise<void> | null = null

function ensureAcertoSeeds(): Promise<void> {
  if (!acertoSeedsReady) {
    acertoSeedsReady = copyToDecember2026().catch((err) => {
      // Nunca derruba a tela: só registra e tenta de novo na próxima instância.
      console.error('acerto seed dezembro-2026 falhou', err)
    })
  }
  return acertoSeedsReady
}

/**
 * 19/12/2026: copiar para Dezembro 2026 os lançamentos do mês da lista que o Vi
 * mandou (Daep 180, Pagamento Clélia −1.050, CapCut Gabi 65,90...), com os mesmos
 * valores, menos "Fórmula Vicente Vi" e "Remedios Eva". Não repete o que
 * dezembro já tem (mesma descrição).
 */
async function copyToDecember2026(): Promise<void> {
  const KEY = 'acerto-dezembro-2026-copia'
  await sql`CREATE TABLE IF NOT EXISTS app_seeds (key TEXT PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT NOW())`
  const done = await sql`SELECT 1 FROM app_seeds WHERE key = ${KEY}`
  if (done.length > 0) return

  // Mês de origem: o mais recente (fora dezembro/2026) que tem os lançamentos do print.
  const [source] = await sql`
    SELECT m.id, m.position FROM months m
    WHERE lower(trim(m.label)) <> 'dezembro 2026'
      AND EXISTS (SELECT 1 FROM expenses e WHERE e.month_id = m.id AND e.description ILIKE 'daep%' AND e.value = 180)
      AND EXISTS (SELECT 1 FROM expenses e WHERE e.month_id = m.id AND e.description ILIKE 'pagamento cl_lia%' AND e.value = -1050)
      AND EXISTS (SELECT 1 FROM expenses e WHERE e.month_id = m.id AND e.description ILIKE 'capcut gabi%' AND e.value = 65.90)
    ORDER BY m.position DESC
    LIMIT 1
  `
  if (!source) {
    console.error('acerto seed: mês de origem não encontrado; nada copiado')
    return
  }

  let [target] = await sql`SELECT id FROM months WHERE lower(trim(label)) = 'dezembro 2026' LIMIT 1`
  if (!target) {
    // Só cria dezembro se o mês de origem for o último da lista (dezembro vem logo depois).
    const [{ max_pos }] = await sql`SELECT COALESCE(MAX(position), 0) AS max_pos FROM months`
    if (Number(max_pos) !== Number(source.position)) {
      console.error('acerto seed: dezembro não existe e o mês de origem não é o último; nada copiado')
      return
    }
    ;[target] = await sql`
      INSERT INTO months (label, position, initial_valor_a_pagar)
      VALUES ('Dezembro 2026', ${Number(max_pos) + 1}, 0)
      RETURNING id
    `
  }

  // Um só comando: a marca e os lançamentos entram juntos, ou nada entra.
  await sql`
    WITH s AS (
      INSERT INTO app_seeds (key) VALUES (${KEY}) ON CONFLICT (key) DO NOTHING RETURNING key
    ),
    base AS (
      SELECT COALESCE(MAX(position), 0) AS p FROM expenses WHERE month_id = ${target.id}
    )
    INSERT INTO expenses (month_id, description, value, formula_string, position)
    SELECT ${target.id}, e.description, e.value, e.formula_string,
           base.p + ROW_NUMBER() OVER (ORDER BY e.position)
    FROM s, base, expenses e
    WHERE e.month_id = ${source.id}
      AND e.description NOT ILIKE 'f_rmula vicente%'
      AND e.description NOT ILIKE 'rem_dios eva%'
      AND NOT EXISTS (
        SELECT 1 FROM expenses d
        WHERE d.month_id = ${target.id} AND lower(trim(d.description)) = lower(trim(e.description))
      )
  `
}

// Compute all blocks in order — valorAPagar chains from previous month's saldo.
export async function getAllMonthBlocks(): Promise<MonthBlock[]> {
  await ensureAcertoSeeds()
  const months = await sql`SELECT * FROM months ORDER BY position`
  const expenses = await sql`SELECT * FROM expenses ORDER BY month_id, position`

  const expensesByMonth = new Map<number, typeof expenses>()
  for (const e of expenses) {
    const list = expensesByMonth.get(e.month_id) ?? []
    list.push(e)
    expensesByMonth.set(e.month_id, list)
  }

  let prevSaldo = 0
  const blocks: MonthBlock[] = []

  for (let i = 0; i < months.length; i++) {
    const m = months[i]
    const monthExpenses = expensesByMonth.get(m.id) ?? []
    const valorAPagar = i === 0 ? Number(m.initial_valor_a_pagar) : prevSaldo
    const totalDescontos = monthExpenses.reduce((s, e) => s + Number(e.value), 0)
    const saldo = valorAPagar - totalDescontos

    const expenseEntries: ExpenseEntry[] = monthExpenses.map((e) => ({
      id: e.id,
      description: e.description,
      rawFormula: e.formula_string ?? null,
      resolvedValue: Number(e.value),
      isFormula: e.formula_string !== null,
    }))

    blocks.push({ monthId: m.id, monthLabel: m.label, valorAPagar, expenses: expenseEntries, totalDescontos, saldo })
    prevSaldo = saldo
  }

  return blocks
}

export async function getMonthSummaries(): Promise<MonthSummary[]> {
  const blocks = await getAllMonthBlocks()
  return blocks.map((b) => ({ monthId: b.monthId, monthLabel: b.monthLabel, saldo: b.saldo, valorAPagar: b.valorAPagar }))
}

export async function getAllExpenseHistory(): Promise<ExpenseHistoryEntry[]> {
  const blocks = await getAllMonthBlocks()
  return blocks.flatMap((b) =>
    b.expenses.map((e) => ({ monthLabel: b.monthLabel, description: e.description, resolvedValue: e.resolvedValue, rawFormula: e.rawFormula }))
  )
}

export async function getLastMonthBlock(): Promise<MonthBlock | null> {
  const blocks = await getAllMonthBlocks()
  return blocks.length > 0 ? blocks[blocks.length - 1] : null
}

export async function addExpenseToMonth(
  monthId: number,
  description: string,
  value: number,
  formulaString?: string
): Promise<void> {
  const [{ max_pos }] = await sql`SELECT COALESCE(MAX(position), 0) as max_pos FROM expenses WHERE month_id = ${monthId}`
  await sql`
    INSERT INTO expenses (month_id, description, value, formula_string, position)
    VALUES (${monthId}, ${description}, ${value}, ${formulaString ?? null}, ${Number(max_pos) + 1})
  `
}

export async function updateExpense(
  expenseId: number,
  description?: string,
  value?: number,
  formulaString?: string
): Promise<void> {
  if (description !== undefined && value !== undefined) {
    await sql`UPDATE expenses SET description = ${description}, value = ${value}, formula_string = ${formulaString ?? null} WHERE id = ${expenseId}`
  } else if (description !== undefined) {
    await sql`UPDATE expenses SET description = ${description} WHERE id = ${expenseId}`
  } else if (value !== undefined) {
    await sql`UPDATE expenses SET value = ${value}, formula_string = ${formulaString ?? null} WHERE id = ${expenseId}`
  }
}

export async function deleteExpense(expenseId: number): Promise<void> {
  await sql`DELETE FROM expenses WHERE id = ${expenseId}`
}

export async function createMonth(
  label: string,
  initialValorAPagar: number
): Promise<void> {
  const [{ max_pos }] = await sql`SELECT COALESCE(MAX(position), 0) as max_pos FROM months`
  await sql`
    INSERT INTO months (label, position, initial_valor_a_pagar)
    VALUES (${label}, ${Number(max_pos) + 1}, ${initialValorAPagar})
  `
}

export async function createMonthWithClone(
  label: string,
  initialValorAPagar: number,
  sourceMonthId: number
): Promise<void> {
  const [{ max_pos }] = await sql`SELECT COALESCE(MAX(position), 0) as max_pos FROM months`
  const [newMonth] = await sql`
    INSERT INTO months (label, position, initial_valor_a_pagar)
    VALUES (${label}, ${Number(max_pos) + 1}, ${initialValorAPagar})
    RETURNING id
  `
  const sourceExpenses = await sql`SELECT * FROM expenses WHERE month_id = ${sourceMonthId} ORDER BY position`
  for (const e of sourceExpenses) {
    await sql`
      INSERT INTO expenses (month_id, description, value, formula_string, position)
      VALUES (${newMonth.id}, ${e.description}, ${e.value}, ${e.formula_string}, ${e.position})
    `
  }
}

export async function deleteMonth(monthId: number): Promise<void> {
  await sql`DELETE FROM months WHERE id = ${monthId}`
}
