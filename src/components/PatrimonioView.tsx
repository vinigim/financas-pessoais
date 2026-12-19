'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Pencil, Trash2, ArrowUpRight } from 'lucide-react'
import { deleteNetWorthItem } from '@/lib/patrimonio-actions'
import {
  GROUP_LABEL,
  itemShare,
  netWorthTotals,
  type AssetGroup,
  type NetWorthItem,
  type SharedInvestmentEquity,
} from '@/lib/patrimonio-shared'
import { formatBRL, cn } from '@/lib/utils'
import { PatrimonioForm } from './PatrimonioForm'

const GROUP_COLOR: Record<AssetGroup | 'shared', string> = {
  aplicacoes: 'bg-emerald-500',
  bens: 'bg-blue-500',
  receber: 'bg-amber-500',
  shared: 'bg-fuchsia-500',
  dividas: 'bg-red-500',
}

const SHARED_LABEL = 'Investimentos com a Gabi'

interface Props {
  items: NetWorthItem[]
  shared: SharedInvestmentEquity[]
}

export function PatrimonioView({ items, shared }: Props) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const totals = netWorthTotals(items, shared)

  // Composição do que soma (sem as dívidas), na ordem da tela.
  const parts: { key: AssetGroup | 'shared'; label: string; value: number }[] = [
    { key: 'aplicacoes' as const, label: GROUP_LABEL.aplicacoes, value: totals.byGroup.aplicacoes },
    { key: 'shared' as const, label: SHARED_LABEL, value: totals.shared },
    { key: 'bens' as const, label: GROUP_LABEL.bens, value: totals.byGroup.bens },
    { key: 'receber' as const, label: GROUP_LABEL.receber, value: totals.byGroup.receber },
  ].filter((p) => p.value > 0)

  return (
    <div className="space-y-4">
      {/* Total */}
      <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-1">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Patrimônio líquido</p>
        <p className="text-3xl font-bold text-white tabular-nums">{formatBRL(totals.net)}</p>
        <p className="text-xs text-slate-500">
          {formatBRL(totals.assets)} em bens e valores a receber
          {totals.debts > 0 ? ` − ${formatBRL(totals.debts)} em dívidas` : ' · nenhuma dívida cadastrada'}
        </p>
      </div>

      {/* Composição */}
      {totals.assets > 0 && (
        <div className="rounded-xl bg-slate-800 border border-slate-700 p-4 space-y-3">
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Composição</p>
          <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5">
            {parts.map((p) => (
              <div
                key={p.key}
                className={GROUP_COLOR[p.key]}
                style={{ width: `${(p.value / totals.assets) * 100}%` }}
                title={`${p.label}: ${formatBRL(p.value)}`}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
            {parts.map((p) => (
              <div key={p.key} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className={cn('w-2.5 h-2.5 rounded-sm', GROUP_COLOR[p.key])} />
                  {p.label}
                </span>
                <span className="tabular-nums text-slate-200">
                  {formatBRL(p.value)}
                  <span className="text-slate-500 text-xs ml-1.5">{Math.round((p.value / totals.assets) * 100)}%</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Section
        title={GROUP_LABEL.aplicacoes}
        total={totals.byGroup.aplicacoes}
        items={items.filter((i) => i.group === 'aplicacoes')}
        color={GROUP_COLOR.aplicacoes}
        editingId={editingId}
        setEditingId={setEditingId}
      />

      {/* Laser e terreno: a sua parte, calculada nas abas deles */}
      {shared.length > 0 && (
        <div>
          <SectionHeader title={SHARED_LABEL} total={totals.shared} />
          <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden">
            {shared.map((s) => (
              <SharedRow key={s.slug} s={s} />
            ))}
          </div>
        </div>
      )}

      <Section
        title={GROUP_LABEL.bens}
        total={totals.byGroup.bens}
        items={items.filter((i) => i.group === 'bens')}
        color={GROUP_COLOR.bens}
        editingId={editingId}
        setEditingId={setEditingId}
      />
      <Section
        title={GROUP_LABEL.receber}
        total={totals.byGroup.receber}
        items={items.filter((i) => i.group === 'receber')}
        color={GROUP_COLOR.receber}
        editingId={editingId}
        setEditingId={setEditingId}
      />
      <Section
        title={GROUP_LABEL.dividas}
        total={totals.byGroup.dividas}
        items={items.filter((i) => i.group === 'dividas')}
        color={GROUP_COLOR.dividas}
        editingId={editingId}
        setEditingId={setEditingId}
        negative
      />

      {adding ? (
        <PatrimonioForm onDone={() => setAdding(false)} />
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
        >
          <Plus size={16} />
          Adicionar item
        </button>
      )}
    </div>
  )
}

function SectionHeader({ title, total, negative }: { title: string; total: number; negative?: boolean }) {
  return (
    <div className="flex items-baseline justify-between mb-2">
      <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">{title}</h2>
      <span className={cn('text-sm tabular-nums', negative ? 'text-red-300' : 'text-slate-300')}>
        {negative && total > 0 ? '− ' : ''}
        {formatBRL(total)}
      </span>
    </div>
  )
}

function Section({ title, total, items, color, editingId, setEditingId, negative }: {
  title: string
  total: number
  items: NetWorthItem[]
  color: string
  editingId: number | null
  setEditingId: (id: number | null) => void
  negative?: boolean
}) {
  // Dívidas só aparecem quando houver alguma; as outras seções sempre aparecem.
  if (negative && items.length === 0) return null
  return (
    <div>
      <SectionHeader title={title} total={total} negative={negative} />
      <div className="rounded-xl bg-slate-800 border border-slate-700 divide-y divide-slate-700/50 overflow-hidden">
        {items.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-slate-500">Nenhum item.</p>
        )}
        {items.map((i) =>
          editingId === i.id ? (
            <div key={i.id} className="p-2">
              <PatrimonioForm initial={i} onDone={() => setEditingId(null)} />
            </div>
          ) : (
            <ItemRow key={i.id} item={i} color={color} negative={negative} onEdit={() => setEditingId(i.id)} />
          )
        )}
      </div>
    </div>
  )
}

function ItemRow({ item, color, negative, onEdit }: {
  item: NetWorthItem
  color: string
  negative?: boolean
  onEdit: () => void
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const share = itemShare(item)
  const partial = item.ownership < 100

  function handleDelete() {
    if (!confirm(`Excluir "${item.name}" do patrimônio?`)) return
    setError('')
    startTransition(async () => {
      const r = await deleteNetWorthItem(item.id)
      if (r.ok) router.refresh()
      else setError(r.error ?? 'Erro')
    })
  }

  const detail = [
    partial ? `${String(item.ownership).replace('.', ',')}% de ${formatBRL(item.value)}` : null,
    item.notes,
  ].filter(Boolean).join(' · ')

  return (
    <div className="group flex items-center gap-3 px-4 py-3">
      <span className={cn('w-1.5 self-stretch rounded-full shrink-0', color)} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-100 truncate">
          {item.name}
          {partial && <span className="text-slate-500 font-normal"> (sua parte)</span>}
        </p>
        {detail && <p className="text-xs text-slate-500 truncate">{detail}</p>}
        {error && <p className="text-xs text-red-400 mt-0.5">{error}</p>}
      </div>
      <span className={cn('text-sm font-semibold tabular-nums shrink-0', negative ? 'text-red-300' : 'text-slate-100')}>
        {negative ? '− ' : ''}{formatBRL(share)}
      </span>
      <div className="flex gap-1 shrink-0 sm:opacity-40 group-hover:opacity-100 transition-opacity">
        <button onClick={onEdit} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-blue-600 transition-colors" title="Editar">
          <Pencil size={13} />
        </button>
        <button onClick={handleDelete} disabled={isPending} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-red-600 disabled:opacity-50 transition-colors" title="Excluir">
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  )
}

function SharedRow({ s }: { s: SharedInvestmentEquity }) {
  const settlementText =
    Math.abs(s.settlement) < 0.01
      ? null
      : s.settlement > 0
        ? `+ ${formatBRL(s.settlement)} de acerto a receber da Gabi`
        : `− ${formatBRL(-s.settlement)} de acerto a pagar à Gabi`
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cn('w-1.5 self-stretch rounded-full shrink-0', GROUP_COLOR.shared)} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-100">
          <Link href={s.href} className="inline-flex items-center gap-1 hover:text-blue-300 transition-colors">
            {s.name} <ArrowUpRight size={13} className="text-slate-500" />
          </Link>
          <span className="text-slate-500 font-normal"> (sua parte)</span>
        </p>
        <p className="text-xs text-slate-500">
          metade {formatBRL(s.half)} − {formatBRL(s.debtHalf)} da sua metade do que falta pagar
          {settlementText ? ` ${settlementText}` : ''}
        </p>
      </div>
      <span className="text-sm font-semibold tabular-nums text-slate-100 shrink-0">{formatBRL(s.net)}</span>
    </div>
  )
}
