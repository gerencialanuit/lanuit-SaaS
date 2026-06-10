import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import AjusteForm from '@/components/AjusteForm'

export const revalidate = 10

const fmtNum  = (n: number) => n.toLocaleString('es-CO')
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

const TIPO_STYLES: Record<string, string> = {
  'POSITIVO': 'bg-green-500/20 text-green-400 border border-green-500/30',
  'NEGATIVO': 'bg-red-500/20 text-red-400 border border-red-500/30',
}

const ESTADO_STYLES: Record<string, string> = {
  'Pendiente': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Aprobado':  'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado': 'bg-zinc-800 text-zinc-400 border border-zinc-700',
}

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; tipo?: string; ref?: string }>
}) {
  const sp         = await searchParams
  const filtEstado = (sp.estado ?? '').trim()
  const filtTipo   = (sp.tipo   ?? '').trim()
  const filtRef    = (sp.ref    ?? '').trim().toUpperCase()

  /* ── fetch ajustes ───────────────────────────────────────────────────── */
  let q = supabase
    .from('ajustes_inventario')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)

  if (filtEstado) q = q.eq('estado', filtEstado)
  if (filtTipo)   q = q.eq('tipo',   filtTipo)
  if (filtRef)    q = q.ilike('referencia', `%${filtRef}%`)

  const { data: ajustes } = await q
  const todos = (ajustes ?? []) as any[]

  /* ── pendientes (para el form) ───────────────────────────────────────── */
  const { data: pendientes } = await supabase
    .from('ajustes_inventario')
    .select('*')
    .eq('estado', 'Pendiente')
    .order('created_at', { ascending: true })

  /* ── productos y ubicaciones para el form ───────────────────────────── */
  const [{ data: productos }, { data: ubicaciones }] = await Promise.all([
    supabase.from('productos').select('referencia, descripcion, unidad_medida, costo_promedio').eq('activo', true).order('referencia'),
    supabase.from('ubicaciones').select('codigo, nombre').order('codigo'),
  ])

  const { data: stocks } = await supabase.from('inventario_resumen').select('referencia, cantidad_disponible')
  const stockMap: Record<string, number> = {}
  for (const s of stocks ?? []) stockMap[s.referencia] = Number(s.cantidad_disponible ?? 0)

  const productosList = (productos ?? []).map(p => ({ ...p, stock: stockMap[p.referencia] ?? 0 }))

  /* ── KPIs ─────────────────────────────────────────────────────────────── */
  const pendientesCount = todos.filter(a => a.estado === 'Pendiente').length
  const aprobados       = todos.filter(a => a.estado === 'Aprobado')
  const positivos       = aprobados.filter(a => a.tipo === 'POSITIVO').reduce((acc: number, a: any) => acc + Number(a.cantidad), 0)
  const negativos       = aprobados.filter(a => a.tipo === 'NEGATIVO').reduce((acc: number, a: any) => acc + Number(a.cantidad), 0)
  const totalAprobados  = aprobados.length

  /* ── resumen por motivo ──────────────────────────────────────────────── */
  const motivoMap: Record<string, number> = {}
  for (const a of aprobados) {
    const m = a.motivo ?? 'Otro'
    motivoMap[m] = (motivoMap[m] ?? 0) + 1
  }
  const topMotivos = Object.entries(motivoMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  const hayFiltros = !!(filtEstado || filtTipo || filtRef)

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Ajustes de Inventario</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Control de faltantes, mermas, daños y correcciones con autorización y bitácora
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${pendientesCount > 0 ? 'border-yellow-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${pendientesCount > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>
            {fmtNum(pendientesCount)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Pendientes de aprobación</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtNum(totalAprobados)}</p>
          <p className="text-xs text-zinc-400 mt-1">Ajustes aprobados (histórico)</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-green-400">+{fmtNum(positivos)}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades ajustadas (+)</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-red-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-red-400">-{fmtNum(negativos)}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades ajustadas (−)</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Columna principal ── */}
        <div className="col-span-2 space-y-4">

          {/* Formulario (con pending integrado) */}
          <AjusteForm
            productos={productosList}
            ubicaciones={ubicaciones ?? []}
            ajustesPendientes={(pendientes ?? []) as any[]}
          />

          {/* Filtros */}
          <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div className="grid grid-cols-4 gap-3 items-end">
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Estado</label>
                <select name="estado" defaultValue={filtEstado}
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                  <option value="">Todos</option>
                  <option value="Pendiente">Pendiente</option>
                  <option value="Aprobado">Aprobado</option>
                  <option value="Cancelado">Cancelado</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Tipo</label>
                <select name="tipo" defaultValue={filtTipo}
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                  <option value="">Todos</option>
                  <option value="POSITIVO">↑ Positivo</option>
                  <option value="NEGATIVO">↓ Negativo</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia</label>
                <input name="ref" defaultValue={filtRef} placeholder="Buscar ref…"
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white font-mono uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
              </div>
              <div className="flex items-end gap-2">
                <button type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
                  Filtrar
                </button>
                {hayFiltros && (
                  <Link href="/inventario/ajustes"
                    className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                    ✕
                  </Link>
                )}
              </div>
            </div>
          </form>

          {/* Tabla bitácora */}
          {todos.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-12 text-center">
              <p className="text-zinc-400 text-sm">Sin ajustes registrados</p>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-zinc-800">
                <h2 className="text-sm font-semibold text-white">
                  Bitácora de ajustes
                  <span className="ml-2 text-xs text-zinc-400 font-normal">{fmtNum(todos.length)} registros</span>
                </h2>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                    <th className="px-4 py-2.5 text-left">Número</th>
                    <th className="px-4 py-2.5 text-left">Referencia</th>
                    <th className="px-4 py-2.5 text-center">Tipo</th>
                    <th className="px-4 py-2.5 text-right">Cantidad</th>
                    <th className="px-4 py-2.5 text-left">Motivo</th>
                    <th className="px-4 py-2.5 text-left">Fecha</th>
                    <th className="px-4 py-2.5 text-left">Aprobado por</th>
                    <th className="px-4 py-2.5 text-left">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {todos.map((a: any) => (
                    <tr key={a.id} className="hover:bg-zinc-900/40 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-zinc-400">{a.numero_ajuste}</td>
                      <td className="px-4 py-2.5">
                        <Link href={`/inventario/kardex?ref=${encodeURIComponent(a.referencia)}`}
                          className="font-mono text-xs text-amber-400 hover:text-amber-300 transition-colors">
                          {a.referencia}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${TIPO_STYLES[a.tipo] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                          {a.tipo === 'POSITIVO' ? '+' : '−'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-white">
                        {fmtNum(Number(a.cantidad))}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400 max-w-[160px] truncate">{a.motivo}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{fmtFecha(a.created_at)}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{a.aprobado_por ?? '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${ESTADO_STYLES[a.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                          {a.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Panel lateral ── */}
        <div className="space-y-4">

          {/* Top motivos */}
          {topMotivos.length > 0 && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Causas más frecuentes</h3>
              <div className="space-y-2.5">
                {topMotivos.map(([motivo, count]) => {
                  const maxCount = topMotivos[0][1]
                  return (
                    <div key={motivo}>
                      <div className="flex items-center justify-between mb-0.5">
                        <p className="text-xs text-zinc-400 truncate max-w-[160px]">{motivo}</p>
                        <p className="text-xs font-semibold text-white ml-2">{count}</p>
                      </div>
                      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-500/60 rounded-full"
                          style={{ width: `${(count / maxCount) * 100}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* SQL migration */}
          <details className="bg-zinc-950 border border-zinc-800/60 rounded-xl">
            <summary className="px-4 py-3 cursor-pointer text-xs text-zinc-400 hover:text-zinc-300">
              📋 SQL Migration requerida
            </summary>
            <pre className="px-4 pb-4 text-[10px] text-green-400 font-mono leading-relaxed overflow-x-auto">{`CREATE TABLE ajustes_inventario (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_ajuste    TEXT NOT NULL UNIQUE,
  estado           TEXT NOT NULL DEFAULT 'Pendiente',
  referencia       TEXT NOT NULL,
  descripcion      TEXT,
  cantidad         DECIMAL(15,4) NOT NULL,
  tipo             TEXT NOT NULL,
  motivo           TEXT NOT NULL,
  ubicacion        TEXT,
  costo_unitario   DECIMAL(15,4),
  solicitado_por   TEXT,
  aprobado_por     TEXT,
  fecha_aprobacion TIMESTAMPTZ,
  observaciones    TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE ajustes_inventario
  DISABLE ROW LEVEL SECURITY;
CREATE INDEX idx_ajustes_ref
  ON ajustes_inventario(referencia);
CREATE INDEX idx_ajustes_estado
  ON ajustes_inventario(estado);`}</pre>
          </details>
        </div>
      </div>
    </div>
  )
}
