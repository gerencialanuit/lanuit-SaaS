import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 10

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}
const fmtNum = (n: number) => n.toLocaleString('es-CO')

const ESTADO_STYLES: Record<string, string> = {
  'Borrador':    'bg-zinc-800 text-zinc-400 border border-zinc-700',
  'Aprobado':    'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'En Tránsito': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Recibido':    'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado':   'bg-red-500/20 text-red-400 border border-red-500/30',
}

const GRUPOS = ['Borrador', 'Aprobado', 'En Tránsito', 'Recibido', 'Cancelado'] as const

export default async function TraspasosPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; ref?: string }>
}) {
  const sp         = await searchParams
  const filtEstado = (sp.estado ?? '').trim()
  const filtRef    = (sp.ref    ?? '').trim().toUpperCase()

  let q = supabase
    .from('traspasos')
    .select('*')
    .order('created_at', { ascending: false })

  if (filtEstado) q = q.eq('estado', filtEstado)
  if (filtRef)    q = q.ilike('referencia', `%${filtRef}%`)

  const { data: traspasos } = await q

  const todos = traspasos ?? []

  // KPIs
  const borrador    = todos.filter(t => t.estado === 'Borrador').length
  const aprobados   = todos.filter(t => t.estado === 'Aprobado').length
  const enTransito  = todos.filter(t => t.estado === 'En Tránsito').length
  const recibidos   = todos.filter(t => t.estado === 'Recibido').length

  // Agrupar
  const grupos = GRUPOS.map(est => ({
    estado: est,
    items:  todos.filter(t => t.estado === est),
  })).filter(g => g.items.length > 0 || g.estado === 'Borrador' || g.estado === 'En Tránsito')

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Traspasos entre Bodegas</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Workflow de traslado interno: Solicitud → Aprobación → Tránsito → Recepción</p>
        </div>
        <Link href="/inventario/traspasos/nuevo"
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
          + Nuevo Traspaso
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Borradores',   value: borrador,   color: 'border-zinc-600',   text: 'text-zinc-400'   },
          { label: 'Aprobados',    value: aprobados,  color: 'border-blue-500',   text: 'text-blue-400'   },
          { label: 'En Tránsito',  value: enTransito, color: 'border-yellow-500', text: 'text-yellow-400' },
          { label: 'Recibidos',    value: recibidos,  color: 'border-green-500',  text: 'text-green-400'  },
        ].map(k => (
          <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-4`}>
            <p className={`text-3xl font-bold font-mono ${k.text}`}>{k.value}</p>
            <p className="text-xs text-zinc-400 mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-3 gap-3 items-end">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Estado</label>
            <select name="estado" defaultValue={filtEstado}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todos</option>
              {GRUPOS.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia</label>
            <input name="ref" defaultValue={filtRef} placeholder="Buscar referencia…"
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white font-mono uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
              Filtrar
            </button>
            {(filtEstado || filtRef) && (
              <Link href="/inventario/traspasos"
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                ✕
              </Link>
            )}
          </div>
        </div>
      </form>

      {/* Sin traspasos */}
      {todos.length === 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
          <p className="text-3xl mb-3">🔄</p>
          <p className="text-zinc-400 font-semibold">Sin traspasos registrados</p>
          <p className="text-zinc-400 text-sm mt-1">Crea el primero con el botón "Nuevo Traspaso"</p>
        </div>
      )}

      {/* Tabla completa */}
      {todos.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                <th className="px-4 py-3 text-left">Número</th>
                <th className="px-4 py-3 text-left">Referencia</th>
                <th className="px-4 py-3 text-right">Cantidad</th>
                <th className="px-4 py-3 text-left">Origen → Destino</th>
                <th className="px-4 py-3 text-left">Motivo</th>
                <th className="px-4 py-3 text-left">Fecha</th>
                <th className="px-4 py-3 text-left">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {todos.map((t: any) => (
                <tr key={t.id} className="hover:bg-zinc-900/40 transition-colors">
                  <td className="px-4 py-2.5">
                    <span className="font-mono text-xs font-semibold text-amber-400">{t.numero_traspaso}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/productos/${encodeURIComponent(t.referencia)}`}
                      className="font-mono text-xs text-zinc-300 hover:text-amber-400 transition-colors">
                      {t.referencia}
                    </Link>
                    {t.descripcion && (
                      <p className="text-[10px] text-zinc-400 truncate max-w-[140px]">{t.descripcion}</p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-white">
                    {fmtNum(Number(t.cantidad))}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400">
                    <span className="text-zinc-400">{t.ubicacion_origen}</span>
                    <span className="text-zinc-700 mx-1.5">→</span>
                    <span className="text-zinc-300">{t.ubicacion_destino}</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400 max-w-[140px] truncate">
                    {t.motivo ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400">
                    {fmtFecha(t.created_at)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${ESTADO_STYLES[t.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                      {t.estado}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/inventario/traspasos/${t.id}`}
                      className="text-xs text-zinc-400 hover:text-amber-400 transition-colors">
                      Ver →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SQL Migration nota */}
      <details className="bg-zinc-950 border border-zinc-800/60 rounded-xl">
        <summary className="px-5 py-3 cursor-pointer text-xs text-zinc-400 hover:text-zinc-300">
          📋 SQL Migration requerida para esta sección
        </summary>
        <pre className="px-5 pb-4 text-[10px] text-green-400 font-mono leading-relaxed overflow-x-auto">{`CREATE TABLE traspasos (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  numero_traspaso   TEXT NOT NULL UNIQUE,
  estado            TEXT NOT NULL DEFAULT 'Borrador',
  referencia        TEXT NOT NULL,
  descripcion       TEXT,
  cantidad          DECIMAL(15,4) NOT NULL,
  ubicacion_origen  TEXT NOT NULL,
  ubicacion_destino TEXT NOT NULL,
  motivo            TEXT,
  solicitado_por    TEXT,
  aprobado_por      TEXT,
  fecha_aprobacion  TIMESTAMPTZ,
  despachado_por    TEXT,
  fecha_despacho    TIMESTAMPTZ,
  recibido_por      TEXT,
  fecha_recepcion   TIMESTAMPTZ,
  observaciones     TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE traspasos DISABLE ROW LEVEL SECURITY;
CREATE INDEX idx_traspasos_estado ON traspasos(estado);
CREATE INDEX idx_traspasos_ref    ON traspasos(referencia);`}</pre>
      </details>
    </div>
  )
}
