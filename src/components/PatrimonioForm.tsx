'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createNetWorthItem, updateNetWorthItem } from '@/lib/patrimonio-actions'
import {
  ASSET_GROUPS,
  GROUP_LABEL,
  itemShare,
  type AssetGroup,
  type NetWorthItem,
} from '@/lib/patrimonio-shared'
import { formatBRL } from '@/lib/utils'

const input =
  'w-full bg-slate-700 border border-slate-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500'
const label = 'text-xs font-medium text-slate-400 mb-1.5 block'

/** Aceita "130.000,00", "130000", "130000.5". */
function parseBRL(s: string): number {
  const t = s.trim().replace(/[R$\s]/g, '')
  if (!t) return NaN
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  return Number(normalized)
}

interface Props {
  initial?: NetWorthItem
  defaultGroup?: AssetGroup
  onDone: () => void
}

export function PatrimonioForm({ initial, defaultGroup, onDone }: Props) {
  const router = useRouter()
  const [name, setName] = useState(initial?.name ?? '')
  const [group, setGroup] = useState<AssetGroup>(initial?.group ?? defaultGroup ?? 'bens')
  const [value, setValue] = useState(initial ? String(initial.value).replace('.', ',') : '')
  const [ownership, setOwnership] = useState(initial ? String(initial.ownership).replace('.', ',') : '100')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  const numValue = parseBRL(value)
  const numOwnership = Number(ownership.replace(',', '.'))

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (isNaN(numValue)) { setError('Informe o valor'); return }
    if (isNaN(numOwnership) || numOwnership <= 0 || numOwnership > 100) {
      setError('A sua parte deve ser entre 1% e 100%')
      return
    }
    const payload = { name, group, value: numValue, ownership: numOwnership, notes: notes || null }
    startTransition(async () => {
      const result = initial
        ? await updateNetWorthItem(initial.id, payload)
        : await createNetWorthItem(payload)
      if (result.ok) {
        onDone()
        router.refresh()
      } else {
        setError(result.error ?? 'Erro ao salvar')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl bg-slate-800 border border-slate-600 p-4 space-y-4">
      <p className="text-sm font-semibold text-slate-200">{initial ? 'Editar item' : 'Novo item'}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>Nome</label>
          <input className={input} placeholder="ex: Apartamento" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div>
          <label className={label}>Tipo</label>
          <select className={`${input} cursor-pointer`} value={group} onChange={(e) => setGroup(e.target.value as AssetGroup)}>
            {ASSET_GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>{group === 'dividas' ? 'Valor da dívida (R$)' : 'Valor total (R$)'}</label>
          <input className={input} inputMode="decimal" placeholder="ex: 130.000,00" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <div>
          <label className={label}>Sua parte (%)</label>
          <input className={input} inputMode="decimal" placeholder="100" value={ownership} onChange={(e) => setOwnership(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Observação <span className="text-slate-500 font-normal">(opcional)</span></label>
          <input className={input} placeholder="ex: valor da tabela Fipe" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      {!isNaN(numValue) && numValue > 0 && !isNaN(numOwnership) && numOwnership > 0 && numOwnership < 100 && (
        <p className="text-xs text-slate-400">
          Conta no patrimônio:{' '}
          <span className="font-semibold text-blue-300">{formatBRL(itemShare({ value: numValue, ownership: numOwnership }))}</span>
        </p>
      )}

      {error && <p className="text-xs text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onDone} className="px-4 py-2 text-sm rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700 transition-colors">
          Cancelar
        </button>
        <button type="submit" disabled={isPending} className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-50 transition-colors">
          {isPending ? 'Salvando...' : initial ? 'Salvar' : 'Adicionar'}
        </button>
      </div>
    </form>
  )
}
