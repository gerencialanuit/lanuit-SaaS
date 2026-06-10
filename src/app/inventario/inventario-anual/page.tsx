import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import InventarioAnualWizard from '@/components/InventarioAnualWizard'

export const revalidate = 0

export default async function InventarioAnualPage() {
  // Estado del sistema
  const { data: params } = await supabase
    .from('parametros_sistema')
    .select('clave, valor')
    .in('clave', ['inventario_congelado', 'inventario_anual_conteo_id'])

  if (!params) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Inventario Físico Anual</h1>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            Ejecuta <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">sql/fase5_inventario_avanzado.sql</code> en Supabase.
          </p>
        </div>
      </div>
    )
  }

  const paramMap = Object.fromEntries((params ?? []).map(p => [p.clave, p.valor]))
  const congelado   = paramMap['inventario_congelado'] === 'true'
  const conteoActId = paramMap['inventario_anual_conteo_id'] ?? ''

  // Conteo anual activo (si hay uno)
  let conteoActivo: any = null
  if (conteoActId) {
    const { data } = await supabase
      .from('conteos_inventario')
      .select('*')
      .eq('id', conteoActId)
      .single()
    conteoActivo = data
  }

  // Últimos 3 inventarios anuales históricos
  const { data: historicos } = await supabase
    .from('conteos_inventario')
    .select('id, numero_conteo, estado, fecha_programada, total_referencias, total_contadas, created_at')
    .eq('es_inventario_anual', true)
    .order('created_at', { ascending: false })
    .limit(5)

  // KPIs del último reconciliado
  const ultimoReconciliado = (historicos ?? []).find(c => c.estado === 'Reconciliado')
  let iraUltimo: number | null = null
  if (ultimoReconciliado) {
    const { data: lineas } = await supabase
      .from('conteos_detalle')
      .select('diferencia')
      .eq('conteo_id', ultimoReconciliado.id)
    if (lineas && lineas.length > 0) {
      const sinDif = lineas.filter(l => Number(l.diferencia ?? 1) === 0).length
      iraUltimo = Math.round((sinDif / lineas.length) * 100)
    }
  }

  // Total de referencias con stock (para mostrar en preparación)
  const { data: invCount } = await supabase
    .from('inventario_resumen')
    .select('referencia', { count: 'exact', head: true })
    .gt('cantidad_total', 0)
  const totalRefs = invCount ? (invCount as any).count ?? 0 : 0

  const fmtFecha = (iso: string) =>
    new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Inventario Físico Anual</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Conteo total del inventario con congelación de movimientos y ajuste masivo de diferencias
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* Banner de congelación activa */}
      {congelado && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-xl px-5 py-3 flex items-center gap-3">
          <span className="text-red-400 text-xl">🔒</span>
          <div>
            <p className="text-red-400 font-semibold text-sm">Inventario congelado</p>
            <p className="text-zinc-400 text-xs">Los movimientos de entrada/salida están bloqueados durante el conteo anual.</p>
          </div>
        </div>
      )}

      {/* KPIs históricos */}
      {ultimoReconciliado && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
            <p className={`text-2xl font-bold font-mono ${iraUltimo !== null ? (iraUltimo >= 95 ? 'text-green-400' : iraUltimo >= 85 ? 'text-amber-400' : 'text-red-400') : 'text-zinc-400'}`}>
              {iraUltimo !== null ? `${iraUltimo}%` : '—'}
            </p>
            <p className="text-xs text-zinc-400 mt-1">IRA — último inventario</p>
          </div>
          <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
            <p className="text-2xl font-bold font-mono text-white">{ultimoReconciliado.total_referencias}</p>
            <p className="text-xs text-zinc-400 mt-1">Referencias contadas</p>
          </div>
          <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
            <p className="text-2xl font-bold font-mono text-white">{fmtFecha(ultimoReconciliado.fecha_programada)}</p>
            <p className="text-xs text-zinc-400 mt-1">Fecha último inventario</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-6">

        {/* ── Wizard principal ── */}
        <div className="col-span-2">
          <InventarioAnualWizard
            congelado={congelado}
            conteoActivo={conteoActivo}
            totalRefs={totalRefs}
          />
        </div>

        {/* ── Historial ── */}
        <div className="space-y-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Historial de inventarios anuales</h3>
            {(historicos ?? []).length === 0 ? (
              <p className="text-zinc-600 text-xs">Sin inventarios registrados aún</p>
            ) : (
              <div className="space-y-3">
                {(historicos ?? []).map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-amber-400">{c.numero_conteo}</p>
                      <p className="text-[10px] text-zinc-500">{fmtFecha(c.fecha_programada)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                        c.estado === 'Reconciliado' ? 'bg-green-500/15 border-green-500/30 text-green-400' :
                        c.estado === 'En Curso'     ? 'bg-blue-500/15 border-blue-500/30 text-blue-400' :
                        c.estado === 'Contado'      ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' :
                        'bg-zinc-800 border-zinc-700 text-zinc-400'
                      }`}>
                        {c.estado}
                      </span>
                      <Link href={`/inventario/conteos/${c.id}`}
                        className="text-[10px] text-zinc-500 hover:text-amber-400 transition-colors">
                        Ver →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Guía */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Proceso recomendado</h3>
            {[
              { paso: '1', label: 'Preparación',  desc: 'Verificar que no haya OCs pendientes ni despachos en tránsito' },
              { paso: '2', label: 'Congelación',  desc: 'Bloquear movimientos — nadie entra ni sale mercancía' },
              { paso: '3', label: 'Conteo físico', desc: 'Equipos cuentan por ubicación, ingresando cantidades reales' },
              { paso: '4', label: 'Diferencias',  desc: 'Revisar y aprobar discrepancias antes del ajuste' },
              { paso: '5', label: 'Ajuste masivo', desc: 'Generar ajustes de inventario y descongelar el sistema' },
            ].map(p => (
              <div key={p.paso} className="flex gap-3">
                <span className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-400 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">{p.paso}</span>
                <div>
                  <p className="text-xs text-white font-medium">{p.label}</p>
                  <p className="text-[10px] text-zinc-500">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
