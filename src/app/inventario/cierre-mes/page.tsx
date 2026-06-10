import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import CierreMesForm from '@/components/CierreMesForm'
import CierresMesTabla from '@/components/CierresMesTabla'

export const revalidate = 0

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtNum = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })

export default async function CierreMesPage() {
  // Cierres existentes
  const { data: cierres, error } = await supabase
    .from('cierres_mes')
    .select('id, periodo, total_referencias, total_unidades, valor_total, creado_por, created_at')
    .order('periodo', { ascending: false })
    .limit(24)

  if (error?.code === '42P01') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Cierre de Mes — Valorización</h1>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            Ejecuta <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">sql/fase5_inventario_avanzado.sql</code> en Supabase.
          </p>
        </div>
      </div>
    )
  }

  // Período actual
  const hoy          = new Date()
  const periodoActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const tieneActual   = (cierres ?? []).some(c => c.periodo === periodoActual)

  // Valorización viva del inventario actual
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')
    .gt('cantidad_total', 0)
  const invArr = inv ?? []
  const refs   = [...new Set(invArr.map((r: any) => r.referencia as string))]

  let valorActual    = 0
  let unidadesActual = 0

  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, costo_promedio_cop, costo_unitario')
      .in('referencia', refs)
    const costoMap: Record<string, number> = {}
    ;(prods ?? []).forEach((p: any) => {
      costoMap[p.referencia] = Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0)
    })
    for (const r of invArr) {
      const qty  = Number((r as any).cantidad_total)
      const cost = costoMap[(r as any).referencia] ?? 0
      valorActual    += qty * cost
      unidadesActual += qty
    }
  }

  // Variación vs último cierre
  const ultimo = (cierres ?? [])[0]
  const variacion = ultimo
    ? ((valorActual - Number(ultimo.valor_total)) / Math.max(1, Number(ultimo.valor_total))) * 100
    : null

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Cierre de Mes — Valorización</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Snapshot del valor del inventario al corte de cada período
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPIs inventario actual */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-zinc-950 border-t-2 border-amber-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(valorActual)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor actual inventario</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtNum(unidadesActual)}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades actuales</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{refs.length.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Referencias con stock</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${
          variacion === null ? 'border-zinc-700' :
          variacion >= 0 ? 'border-green-600' : 'border-red-600'
        }`}>
          <p className={`text-2xl font-bold font-mono ${
            variacion === null ? 'text-zinc-500' :
            variacion >= 0 ? 'text-green-400' : 'text-red-400'
          }`}>
            {variacion === null ? '—' : `${variacion >= 0 ? '+' : ''}${variacion.toFixed(1)}%`}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Vs. último cierre</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Historial de cierres ── */}
        <div className="col-span-2">
          {(cierres ?? []).length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
              <p className="text-4xl mb-3">📊</p>
              <p className="text-zinc-400 text-sm">No hay cierres registrados aún</p>
              <p className="text-zinc-600 text-xs mt-1">Genera el primer cierre del período actual</p>
            </div>
          ) : (
            <CierresMesTabla cierres={cierres ?? []} />
          )}
        </div>

        {/* ── Panel de generación ── */}
        <div className="space-y-4">
          <CierreMesForm
            periodoActual={periodoActual}
            tieneActual={tieneActual}
            valorActual={valorActual}
            refs={refs.length}
            unidades={unidadesActual}
          />

          {/* Info */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">¿Para qué sirve el cierre?</h3>
            <div className="space-y-2 text-xs text-zinc-400">
              <p>📸 Captura un <strong className="text-zinc-200">snapshot</strong> del inventario valorizado al cierre del período.</p>
              <p>📊 Permite comparar la evolución del inventario mes a mes.</p>
              <p>🔍 El detalle por referencia queda guardado en el campo <code className="text-zinc-300">snapshot</code>.</p>
              <p>⚠ Una vez generado no puede modificarse ni eliminarse.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
