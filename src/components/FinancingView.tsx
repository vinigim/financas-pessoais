'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarClock, CircleCheck, Circle, TriangleAlert, X } from 'lucide-react'
import { setInstallmentPaid } from '@/lib/financing-actions'
import {
  PEOPLE,
  PERSON_LABEL,
  daysBetween,
  formatDate,
  investmentSplit,
  lateCharge,
  monthLabelOf,
  type Financing,
  type FinancingExpense,
  type Installment,
  type Person,
} from '@/lib/financing-shared'
import { formatBRL, cn } from '@/lib/utils'

interface Props {
  financing: Financing
  installments: Installment[]
  expenses: FinancingExpense[]
  today: string
}

const PERSON_COLOR: Record<Person, string> = { vi: 'bg-blue-500', gabi: 'bg-fuchsia-500' }
const PERSON_TEXT: Record<Person, string> = { vi: 'text-blue-400', gabi: 'text-fuchsia-400' }

function dueText(days: number): string {
  if (days === 0) return 'vence hoje'
  if (days === 1) return 'vence amanhã'
  return `vence em ${days} dias`
}

export function FinancingView({ financing, installments, expenses, today }: Props) {
  const split = investmentSplit(installments, expenses)
  const expensesTotal = expenses.reduce((s, e) => s + e.amount, 0)
  const total = installments.reduce((s, i) => s + i.amount, 0)
  const paidList = installments.filter((i) => i.paid)
  const open = installments.filter((i) => !i.paid)
  const paidTotal = paidList.reduce((s, i) => s + i.amount, 0)
  const openTotal = total - paidTotal
  const pct = total > 0 ? (paidTotal / total) * 100 : 0

  const overdue = open.filter((i) => i.dueDate < today)
  const overdueCharges = overdue.reduce((s, i) => s + lateCharge(i, financing, today), 0)

  // Próximo vencimento em aberto (os boletos do mesmo dia vão juntos).
  const nextDue = open.find((i) => i.dueDate >= today)?.dueDate ?? null
  const nextGroup = nextDue ? open.filter((i) => i.dueDate === nextDue) : []
  const lastDue = installments.at(-1)?.dueDate ?? null

  // Agrupa por mês de vencimento.
  const months: { key: string; items: Installment[] }[] = []
  for (const i of installments) {
    const key = i.dueDate.slice(0, 7)
    const last = months.at(-1)
    if (last && last.key === key) last.items.push(i)
    else months.push({ key, items: [i] })
  }

  return (
    <div className="space-y-4">
      {/* Investimento total, meio a meio */}
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-1">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Investimento total</p>
        <p className="text-2xl font-bold text-white tabular-nums">{formatBRL(split.total)}</p>
        <p className="text-xs text-slate-500">
          {formatBRL(total)} em boletos + {formatBRL(expensesTotal)} em entrada e acessórios · metade de cada um:{' '}
          <span className="text-slate-300 tabular-nums">{formatBRL(split.share)}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {PEOPLE.map((p) => {
          const pctPerson = split.share > 0 ? Math.min(100, (split.paid[p] / split.share) * 100) : 0
          return (
            <div key={p} className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{PERSON_LABEL[p]} já desembolsou</p>
              <p className={cn('text-xl sm:text-2xl font-bold tabular-nums', PERSON_TEXT[p])}>{formatBRL(split.paid[p])}</p>
              <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className={cn('h-full', PERSON_COLOR[p])} style={{ width: `${pctPerson}%` }} />
              </div>
              <p className="text-xs text-slate-500">
                {split.remaining[p] > 0
                  ? `faltam ${formatBRL(split.remaining[p])} para a metade`
                  : 'já completou a metade'}
              </p>
            </div>
          )
        })}
      </div>

      {Math.abs(split.gap) >= 0.01 && (
        <p className="text-sm text-slate-400 px-1">
          Até agora {split.gap > 0 ? 'o Vi' : 'a Gabi'} pagou {formatBRL(Math.abs(split.gap))} a mais. Para ficar meio a meio
          hoje, {split.gap > 0 ? 'a Gabi' : 'o Vi'} acertaria{' '}
          <span className="text-slate-200 tabular-nums">{formatBRL(Math.abs(split.gap) / 2)}</span>.
        </p>
      )}

      {/* Boletos: resumo */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Boletos pagos</p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">{formatBRL(paidTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">{paidList.length} de {installments.length} boletos</p>
        </div>
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Boletos a pagar</p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums">{formatBRL(openTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">
            {open.length} boletos{lastDue && open.length > 0 ? ` · até ${formatDate(lastDue)}` : ''}
          </p>
        </div>
      </div>

      {/* Progresso */}
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="uppercase tracking-wide font-medium">Boletos {formatBRL(total)}</span>
          <span className="tabular-nums">{Math.round(pct)}% quitado</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-700 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Atrasados */}
      {overdue.length > 0 && (
        <div className="rounded-xl bg-red-500/5 border border-red-500/30 p-4 space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium text-red-300 uppercase tracking-wide">
            <TriangleAlert size={13} /> Em atraso
          </p>
          <p className="text-sm text-slate-200">
            {overdue.length} {overdue.length === 1 ? 'boleto vencido' : 'boletos vencidos'}:{' '}
            {formatBRL(overdue.reduce((s, i) => s + i.amount, 0))} + cerca de {formatBRL(overdueCharges)} de multa e juros hoje.
          </p>
          <p className="text-xs text-slate-500">
            Multa de {formatBRL(financing.lateFee)} por boleto e juros de {formatBRL(financing.dailyInterest)} por dia.
          </p>
        </div>
      )}

      {/* Próximo vencimento */}
      {nextDue && (
        <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-4 space-y-1">
          <p className="flex items-center gap-2 text-xs font-medium text-amber-300 uppercase tracking-wide">
            <CalendarClock size={13} /> Próximo vencimento
          </p>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-200">
              {formatDate(nextDue)}{' '}
              <span className="text-slate-500 text-xs">
                · {dueText(daysBetween(today, nextDue))} · {nextGroup.length} {nextGroup.length === 1 ? 'boleto' : 'boletos'}
              </span>
            </span>
            <span className="tabular-nums text-slate-100 font-semibold">
              {formatBRL(nextGroup.reduce((s, i) => s + i.amount, 0))}
            </span>
          </div>
        </div>
      )}

      {open.length === 0 && (
        <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/30 p-4 text-sm text-emerald-300">
          Financiamento quitado.
        </div>
      )}

      {/* Entrada e acessórios */}
      {expenses.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-2">Entrada e acessórios</h2>
          <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden">
            {expenses.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className={cn('w-1.5 self-stretch rounded-full shrink-0', PERSON_COLOR[e.paidBy])} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-100 truncate">{e.description}</p>
                  <p className="text-xs text-slate-500">pago por {PERSON_LABEL[e.paidBy]}</p>
                </div>
                <span className="text-sm tabular-nums text-slate-100 shrink-0">{formatBRL(e.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Parcelas por mês */}
      <div>
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-2">Boletos</h2>
        <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden">
          {months.map(({ key, items }) => {
            const allPaid = items.every((i) => i.paid)
            return (
              <div key={key} className={cn('px-4 py-2.5', allPaid && 'bg-slate-800/40')}>
                <p className={cn('text-xs font-medium uppercase tracking-wide mb-1', allPaid ? 'text-slate-500' : 'text-slate-300')}>
                  {monthLabelOf(items[0].dueDate)}
                  <span className="normal-case tracking-normal text-slate-500 font-normal">
                    {' '}· {formatBRL(items.reduce((s, i) => s + i.amount, 0))}
                  </span>
                </p>
                <div className="space-y-0.5">
                  {items.map((i) => (
                    <InstallmentRow key={i.id} inst={i} financing={financing} today={today} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function InstallmentRow({
  inst,
  financing,
  today,
  label,
  monthOnly = false,
}: {
  inst: Installment
  financing: Financing
  today: string
  /** Nome da parcela na lista; padrão "Boleto <número>". */
  label?: string
  /** Mostra só o mês, sem dia de vencimento (quando não há dia combinado). */
  monthOnly?: boolean
}) {
  const name = label ?? `Boleto ${inst.docNumber}`
  const router = useRouter()
  const [error, setError] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [isPending, startTransition] = useTransition()
  const late = inst.paid ? 0 : lateCharge(inst, financing, today)

  function save(paidBy: Person | null) {
    setError('')
    setChoosing(false)
    startTransition(async () => {
      const r = await setInstallmentPaid(inst.id, paidBy)
      if (r.ok) router.refresh()
      else setError(r.error ?? 'Erro')
    })
  }

  function handleClick() {
    if (inst.paid) {
      if (confirm(`Desmarcar "${name}"${monthOnly ? '' : ` (${formatDate(inst.dueDate)})`} como pago?`)) save(null)
    } else {
      setChoosing((c) => !c)
    }
  }

  const paidText = inst.paid
    ? ` · pago${inst.paidBy ? ` por ${PERSON_LABEL[inst.paidBy]}` : ''}${inst.paidAt ? ` em ${formatDate(inst.paidAt)}` : ''}`
    : ''

  return (
    <div className="py-1">
      <div className="flex items-center gap-3">
        <button
          onClick={handleClick}
          disabled={isPending}
          className={cn(
            'p-1 -ml-1 rounded-lg transition-colors disabled:opacity-50',
            inst.paid ? 'text-emerald-400 hover:text-emerald-300' : 'text-slate-500 hover:text-white hover:bg-emerald-600'
          )}
          title={inst.paid ? 'Desmarcar como pago' : 'Marcar como pago'}
        >
          {inst.paid ? <CircleCheck size={18} /> : <Circle size={18} />}
        </button>
        <div className="flex-1 min-w-0">
          <p className={cn('text-sm', inst.paid ? 'text-slate-400' : 'text-slate-100')}>
            {name}{' '}
            <span className="text-xs text-slate-500">
              {monthOnly ? '' : `· vence ${formatDate(inst.dueDate)}`}
              {paidText}
            </span>
          </p>
          {late > 0 && (
            <p className="text-xs text-red-400">
              Atrasado {daysBetween(inst.dueDate, today)} dias · multa e juros ≈ {formatBRL(late)}
            </p>
          )}
          {error && <p className="text-xs text-red-400 mt-0.5">{error}</p>}
        </div>
        <span className={cn('text-sm tabular-nums shrink-0', inst.paid ? 'text-slate-500 line-through decoration-slate-600' : 'text-slate-100')}>
          {formatBRL(inst.amount)}
        </span>
      </div>
      {choosing && (
        <div className="flex items-center gap-2 pl-8 pt-1.5">
          <span className="text-xs text-slate-400">Quem pagou?</span>
          {PEOPLE.map((p) => (
            <button
              key={p}
              onClick={() => save(p)}
              disabled={isPending}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-medium text-white disabled:opacity-50 transition-opacity hover:opacity-90',
                PERSON_COLOR[p]
              )}
            >
              {PERSON_LABEL[p]}
            </button>
          ))}
          <button onClick={() => setChoosing(false)} className="p-1 text-slate-500 hover:text-slate-200" title="Cancelar">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
