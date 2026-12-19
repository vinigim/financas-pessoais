import { getFinancing } from '@/lib/financing'
import { todaySaoPaulo } from '@/lib/financing-shared'
import { FinancingView } from '@/components/FinancingView'

export const dynamic = 'force-dynamic'

export default async function FinanciamentoPage() {
  const data = await getFinancing('laser')
  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Financiamento do laser</h1>
        <p className="text-sm text-slate-400 mt-1">
          {data
            ? `Investimento do laser dividido meio a meio entre Vi e Gabi · boletos da ${data.financing.creditor} (${data.financing.reference ?? ''})`
            : 'Boletos do laser, o que já foi pago e o que falta.'}
        </p>
      </div>
      {data ? (
        <FinancingView
          financing={data.financing}
          installments={data.installments}
          expenses={data.expenses}
          today={todaySaoPaulo()}
        />
      ) : (
        <p className="text-sm text-slate-500">Financiamento não encontrado.</p>
      )}
    </main>
  )
}
