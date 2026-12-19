import { getFinancing } from '@/lib/financing'
import { todaySaoPaulo } from '@/lib/financing-shared'
import { TerrenoView } from '@/components/TerrenoView'

export const dynamic = 'force-dynamic'

export default async function TerrenoPage() {
  const data = await getFinancing('terreno')
  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Terreno</h1>
        <p className="text-sm text-slate-400 mt-1">
          Terreno comprado junto, dividido meio a meio entre Vi e Gabi, com o restante em parcelas mensais.
        </p>
      </div>
      {data ? (
        <TerrenoView
          financing={data.financing}
          installments={data.installments}
          expenses={data.expenses}
          today={todaySaoPaulo()}
        />
      ) : (
        <p className="text-sm text-slate-500">Terreno não encontrado.</p>
      )}
    </main>
  )
}
