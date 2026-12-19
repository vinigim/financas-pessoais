import sql from './db'
import type { Financing, FinancingExpense, Installment, Person } from './financing-shared'

// Financiamento do laser (DEKA SmartXide Punto), pedido 1240 da Premium Tech.
// 32 boletos de R$ 9.375,00 em duas séries (02 e 03), um de cada por mês,
// vencendo dia 30 (28 em fevereiro), de 30/08/2026 a 30/11/2027.
// Multa de R$ 187,50 e juros de R$ 2,81 por dia de atraso, conforme os boletos.
const LASER = {
  slug: 'laser',
  name: 'Financiamento do laser',
  creditor: 'Premium Tech Ltda',
  payer: 'Cerazi Medicina LTDA',
  reference: 'Pedido 1240 · DEKA SmartXide Punto',
  lateFee: 187.5,
  dailyInterest: 2.81,
  amount: 9375,
  firstMonth: { year: 2026, month: 8 }, // agosto de 2026
  months: 16,
  // O Vi pagou todos os boletos até dezembro de 2026 (informado em 19/12/2026).
  paidThrough: '2026-12-31',
  paidThroughBy: 'vi',
  // Demais desembolsos do investimento, divididos meio a meio entre Vi e Gabi.
  expenses: [
    { description: 'Entrada do laser', amount: 98000, paidBy: 'gabi' },
    { description: 'Cases Laser e Freddo', amount: 6440, paidBy: 'vi' },
    { description: 'Freddo', amount: 24832, paidBy: 'vi' },
  ],
}

function laserInstallments() {
  const docs: string[] = []
  const dues: string[] = []
  const seqs: number[] = []
  const paid: boolean[] = []
  for (let i = 0; i < LASER.months; i++) {
    const total = LASER.firstMonth.month - 1 + i
    const year = LASER.firstMonth.year + Math.floor(total / 12)
    const month = (total % 12) + 1
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const due = `${year}-${String(month).padStart(2, '0')}-${String(Math.min(30, lastDay)).padStart(2, '0')}`
    for (const [s, series] of ['02', '03'].entries()) {
      docs.push(`${series}-${i + 1}`)
      dues.push(due)
      seqs.push(i * 2 + s + 1)
      paid.push(due <= LASER.paidThrough)
    }
  }
  return { docs, dues, seqs, paid }
}

// Criadas sob demanda, como as outras tabelas. Na primeira vez, cadastra o
// financiamento do laser com as 32 parcelas; depois disso não mexe mais nele.
let schemaReady: Promise<void> | null = null

export function ensureFinancingSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS financings (
          id SERIAL PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          creditor TEXT NOT NULL,
          payer TEXT NOT NULL,
          reference TEXT,
          late_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
          daily_interest NUMERIC(12,2) NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `
      await sql`
        CREATE TABLE IF NOT EXISTS financing_installments (
          id SERIAL PRIMARY KEY,
          financing_id INTEGER NOT NULL REFERENCES financings(id) ON DELETE CASCADE,
          seq INTEGER NOT NULL,
          doc_number TEXT NOT NULL,
          due_date DATE NOT NULL,
          amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
          paid BOOLEAN NOT NULL DEFAULT FALSE,
          paid_at DATE,
          paid_by TEXT CHECK (paid_by IN ('vi','gabi')),
          UNIQUE (financing_id, doc_number)
        )
      `
      await sql`
        CREATE TABLE IF NOT EXISTS financing_expenses (
          id SERIAL PRIMARY KEY,
          financing_id INTEGER NOT NULL REFERENCES financings(id) ON DELETE CASCADE,
          description TEXT NOT NULL,
          amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
          paid_by TEXT NOT NULL CHECK (paid_by IN ('vi','gabi')),
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `
      const { docs, dues, seqs, paid } = laserInstallments()
      const exDesc = LASER.expenses.map((e) => e.description)
      const exAmount = LASER.expenses.map((e) => e.amount)
      const exBy = LASER.expenses.map((e) => e.paidBy)
      // Um só comando: ou entra o financiamento com parcelas e despesas, ou nada.
      await sql`
        WITH f AS (
          INSERT INTO financings (slug, name, creditor, payer, reference, late_fee, daily_interest)
          VALUES (${LASER.slug}, ${LASER.name}, ${LASER.creditor}, ${LASER.payer},
                  ${LASER.reference}, ${LASER.lateFee}, ${LASER.dailyInterest})
          ON CONFLICT (slug) DO NOTHING
          RETURNING id
        ), inst AS (
          INSERT INTO financing_installments (financing_id, seq, doc_number, due_date, amount, paid, paid_by)
          SELECT f.id, p.seq, p.doc, p.due, ${LASER.amount}, p.paid,
                 CASE WHEN p.paid THEN ${LASER.paidThroughBy}::text END
          FROM f, unnest(${seqs}::int[], ${docs}::text[], ${dues}::date[], ${paid}::boolean[])
            AS p(seq, doc, due, paid)
        )
        INSERT INTO financing_expenses (financing_id, description, amount, paid_by)
        SELECT f.id, e.description, e.amount, e.paid_by
        FROM f, unnest(${exDesc}::text[], ${exAmount}::numeric[], ${exBy}::text[])
          WITH ORDINALITY AS e(description, amount, paid_by, ord)
        ORDER BY e.ord
      `
    })().catch((err) => {
      schemaReady = null
      throw err
    })
  }
  return schemaReady
}

function toDateString(d: unknown): string {
  // DATE vem como Date (meia-noite UTC) ou string, conforme o driver.
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10)
}

export async function getFinancing(
  slug: string
): Promise<{ financing: Financing; installments: Installment[]; expenses: FinancingExpense[] } | null> {
  await ensureFinancingSchema()
  const rows = await sql`SELECT * FROM financings WHERE slug = ${slug}`
  if (rows.length === 0) return null
  const r = rows[0]
  const financing: Financing = {
    id: Number(r.id),
    slug: String(r.slug),
    name: String(r.name),
    creditor: String(r.creditor),
    payer: String(r.payer),
    reference: r.reference === null ? null : String(r.reference),
    lateFee: Number(r.late_fee),
    dailyInterest: Number(r.daily_interest),
  }
  const inst = await sql`
    SELECT * FROM financing_installments WHERE financing_id = ${financing.id} ORDER BY due_date, seq
  `
  const installments: Installment[] = inst.map((i) => ({
    id: Number(i.id),
    seq: Number(i.seq),
    docNumber: String(i.doc_number),
    dueDate: toDateString(i.due_date),
    amount: Number(i.amount),
    paid: Boolean(i.paid),
    paidAt: i.paid_at === null ? null : toDateString(i.paid_at),
    paidBy: i.paid_by === null ? null : (String(i.paid_by) as Person),
  }))
  const ex = await sql`SELECT * FROM financing_expenses WHERE financing_id = ${financing.id} ORDER BY id`
  const expenses: FinancingExpense[] = ex.map((e) => ({
    id: Number(e.id),
    description: String(e.description),
    amount: Number(e.amount),
    paidBy: String(e.paid_by) as Person,
  }))
  return { financing, installments, expenses }
}

/** Marca o boleto como pago por alguém (paidBy) ou, com null, como em aberto. */
export async function setInstallmentPaidRow(id: number, paidBy: Person | null, paidAt: string): Promise<void> {
  await ensureFinancingSchema()
  if (paidBy) {
    await sql`
      UPDATE financing_installments SET paid = TRUE, paid_by = ${paidBy}, paid_at = ${paidAt} WHERE id = ${id}
    `
  } else {
    await sql`
      UPDATE financing_installments SET paid = FALSE, paid_by = NULL, paid_at = NULL WHERE id = ${id}
    `
  }
}
