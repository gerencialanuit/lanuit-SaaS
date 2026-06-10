import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import ConteoForm from '@/components/ConteoForm'

export const revalidate = 10

export type ConteoHeader = {
  id:                string
  numero_conteo:     string
  nombre:            string | null
  ciclo:             string | null
  clasificacion_abc: string
  ubicacion:         string | null
  estado:            'Programado' | 'En Curso' | 'Contado' | 'Reconciliado' | 'Cancelado'
  fecha_programada:  string
  fecha_inicio:      string | null
  fecha_fin:         string | null
  total_referencias: number
  total_contadas:    number
  observaciones:     string | null
  created_at:        string
}

const ESTADO_STYLES: Record<string, string> = {
  Programado:   'bg-zinc-800 text-zinc-300 border border-zinc-700',
  'En Curso':   'bg-blue-500/15 text-blue-400 border border-blue-500/30',
  Contado:      'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  Reconciliado: 'bg-green-500/15 text-green-400 border border-green-500/30',
  Cancelado:    'bg-red-500/15 text-red-400 border border-red-500/30',
}

const CICLO_BADGE: Record<string, string> = {
  Mensual:     'bg-purple-500/15 text-purple-400 border border-purple-500/30',
  Trimestral:  'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30',
  Semestral:   'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30',
  Anual:       'bg-zinc-800 text-zinc-400 border border-zinc-700',
  Spot:        'bg-orange-500/15 text-orange-400 border border-orange-500/30',
}

const fmtFecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export default async function ConteosPage() {
  const { data: conteosRaw, error } = await supabase
    .from('conteos_inventario')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error?.code === '42P01') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Conteos Cíclicos</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Programación y ejecución de conteos físicos de inventario</p>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            Ejecuta <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">sql/fase5_conteos_ciclicos.sql</code> en Supabase.
          </p>
        </div>
      </div>
    )
  }

  const conteos = (conteosRaw ?? []) as ConteoHeader[]

  // KPIs
  const programados   = conteos.filter(c => c.estado === 'Programado').length
  const enCurso       = conteos.filter(c => c.estado === 'En Curso').length
  const contados      = conteos.filter(c => c.estado === 'Contado').length
  const reconciliados = conteos.filter(c => c.estado === 'Reconciliado').length

  // IRA global (accuracy) de conteos reconciliados
  const reconciliadosList = conteos.filter(c => c.estado === 'Reconciliado')
  const iraRefs   = reconciliadosList.reduce((s, c) => s + c.total_referencias, 0)
  const iraOk     = reconciliadosList.reduce((s, c) => s + c.total_contadas, 0) // ← refinado abajo
  const iraGlobal = iraRefs > 0 ? Math.round((iraOk / iraRefs) * 100) : null

  // Productos para el form
  const { data: productos } = await supabase
    .from('productos')
    .select('referencia, descripcion')
    .eq('activo', true)
    .order('referencia')
    .limit(10) // solo para mostrar el count

  const { data: invCount } = await supabase
    .from('inventario_resumen')
    .select('referencia')
    .gt('cantidad_disponible', 0)

  const totalProductosConStock = invCount?.length ?? 0

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Conteos Cíclicos</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Programación y ejecución de conteos físicos · metodología ABC
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${programados > 0 ? 'border-zinc-500' : 'border-zinc-700'}`}>
          <p className="text-2xl font-bold font-mono text-zinc-300">{programados}</p>
          <p className="text-xs text-zinc-400 mt-1">Programados</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${enCurso > 0 ? 'border-blue-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${enCurso > 0 ? 'text-blue-400' : 'text-zinc-400'}`}>{enCurso}</p>
          <p className="text-xs text-zinc-400 mt-1">En Curso</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${contados > 0 ? 'border-amber-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${contados > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>{contados}</p>
          <p className="text-xs text-zinc-400 mt-1">Pte. reconciliar</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-green-400">{reconciliados}</p>
          <p className="text-xs text-zinc-400 mt-1">Reconciliados</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Columna principal: tabla de conteos ── */}
        <div className="col-span-2 space-y-4">

          {conteos.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
              <p className="text-4xl mb-3">📋</p>
              <p className="text-zinc-400 text-sm">No hay conteos registrados aún</p>
              <p className="text-zinc-600 text-xs mt-1">Crea el primero con el formulario de la derecha</p>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Historial de conteos
                  <span className="ml-2 text-xs text-zinc-400 font-normal">{conteos.length} registros</span>
                </h2>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                    <th className="text-left px-4 py-3">Número</th>
                    <th className="text-left px-4 py-3">Nombre / Ciclo</th>
                    <th className="text-center px-3 py-3">ABC</th>
                    <th className="text-right px-4 py-3">Refs.</th>
                    <th className="text-right px-4 py-3">Avance</th>
                    <th className="text-left px-4 py-3">Fecha</th>
                    <th className="text-center px-4 py-3">Estado</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {conteos.map(c => {
                    const pct = c.total_referencias > 0
                      ? Math.round((c.total_contadas / c.total_referencias) * 100)
                      : 0
                    return (
                      <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono font-bold text-amber-400 text-[11px]">{c.numero_conteo}</td>
                        <td className="px-4 py-2.5">
                          <p className="text-white">{c.nombre ?? '—'}</p>
                          {c.ciclo && (
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${CICLO_BADGE[c.ciclo] ?? ''}`}>
                              {c.ciclo}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`font-black text-sm ${
                            c.clasificacion_abc === 'A' ? 'text-green-400' :
                            c.clasificacion_abc === 'B' ? 'text-amber-400' :
                            c.clasificacion_abc === 'C' ? 'text-zinc-400' : 'text-zinc-500'
                          }`}>
                            {c.clasificacion_abc}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-zinc-300">{c.total_referencias}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 justify-end">
                            <div className="w-14 bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                              <div className={`h-full rounded-full ${pct === 100 ? 'bg-green-500' : 'bg-amber-500'}`}
                                style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-zinc-400 w-8 text-right tabular-nums">{pct}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-400">{fmtFecha(c.fecha_programada)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ESTADO_STYLES[c.estado] ?? ''}`}>
                            {c.estado}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Link href={`/inventario/conteos/${c.id}`}
                            className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold transition-colors">
                            Ver →
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Panel lateral: form ── */}
        <div className="space-y-4">
          <ConteoForm totalProductosConStock={totalProductosConStock} />

          {/* Guía metodológica */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Metodología cíclica ABC</h3>
            <div className="space-y-2">
              {[
                { clase: 'A', ciclo: 'Mensual',    color: 'text-green-400',  desc: 'Alto valor / rotación' },
                { clase: 'B', ciclo: 'Trimestral', color: 'text-amber-400',  desc: 'Impacto medio' },
                { clase: 'C', ciclo: 'Semestral',  color: 'text-zinc-400',   desc: 'Bajo impacto' },
              ].map(r => (
                <div key={r.clase} className="flex items-center gap-3">
                  <span className={`font-black text-base w-4 ${r.color}`}>{r.clase}</span>
                  <div className="flex-1">
                    <p className="text-xs text-white">{r.ciclo}</p>
                    <p className="text-[10px] text-zinc-500">{r.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-zinc-600 leading-relaxed border-t border-zinc-800 pt-2">
              Clasificación por valor de inventario (Stock × Costo promedio COP).
              Clase A = 80% del valor · B = 80–95% · C = 95–100%.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
