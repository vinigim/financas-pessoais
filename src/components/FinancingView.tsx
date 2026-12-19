'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarClock, CircleCheck, Circle, TriangleAlert } from 'lucide-react'
import { setInstallmentPaid } from '@/lib/financing-actions'
import {
  daysBetween,
  formatDate,
  lateCharge,
  monthLabelOf,
  type Financing,
  type Installment,
} from '@/lib/financing-shared'
import { formatBRL, cn } from '@/lib/utils'

interface Props {
  financing: Financing
  installments: Installment[]
  today: string
}

function dueText(days: number): string {
  if (days === 0) return 'vence hoje'
  if (days === 1) return 'vence amanhã'
  return `vence em ${days} dias`
}

export function FinancingView({ financing, installments, today }: Props) {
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
      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Já pago</p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">{formatBRL(paidTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">{paidList.length} de {installments.length} boletos</p>
        </div>
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">Falta pagar</p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums">{formatBRL(openTotal)}</p>
          <p className="text-xs text-slate-500 mt-1">
            {open.length} boletos{lastDue && open.length > 0 ? ` · até ${formatDate(lastDue)}` : ''}
          </p>
        </div>
      </div>

      {/* Progresso */}
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="uppercase tracking-wide font-medium">Total {formatBRL(total)}</span>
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

function InstallmentRow({ inst, financing, today }: { inst: Installment; financing: Financing; today: string }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const late = inst.paid ? 0 : lateCharge(inst, financing, today)

  function toggle() {
    if (inst.paid && !confirm(`Desmarcar o boleto ${inst.docNumber} (${formatDate(inst.dueDate)}) como pago?`)) return
    setError('')
    startTransition(async () => {
      const r = await setInstallmentPaid(inst.id, !inst.paid)
      if (r.ok) router.refresh()
      else setError(r.error ?? 'Erro')
    })
  }

  return (
    <div className="flex items-center gap-3 py-1">
      <button
        onClick={toggle}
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
          Boleto {inst.docNumber}{' '}
          <span className="text-xs text-slate-500">
            · vence {formatDate(inst.dueDate)}
            {inst.paid ? (inst.paidAt ? ` · pago em ${formatDate(inst.paidAt)}` : ' · pago') : ''}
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
  )
}
