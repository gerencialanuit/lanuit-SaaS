import { supabase } from '@/lib/supabase'
import { crearMovimiento } from '@/app/actions'
import Link from 'next/link'
import FechaHoyInput from '@/components/FechaHoyInput'

export const revalidate = 30

export default async function MovimientosPage() {
  const [{ data: movimientos }, { data: tipos }, { data: ubicaciones }, { data: productos }, { data: proyectos }] = await Promise.all([
    supabase.from('movimientos').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('tipos_movimiento').select('codigo,descripcion').eq('activo', true),
    supabase.from('ubicaciones').select('codigo,nombre').eq('activo', true),
    supabase.from('productos').select('referencia,descripcion').eq('activo', true),
    supabase.from('proyectos').select('id_proyecto,nombre').eq('activo', true),
  ])

  const tiposColor: Record<string, string> = {
    ENTRADA: 'bg-green-500/20 text-green-400', SALIDA: 'bg-red-500/20 text-red-400',
    TRASLADO: 'bg-blue-500/20 text-blue-400', AJUSTE_ENTRADA: 'bg-teal-500/20 text-teal-400',
    AJUSTE_SALIDA: 'bg-orange-500/20 text-orange-400', RESERVA: 'bg-yellow-500/20 text-yellow-400',
  }


  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Movimientos</h1>
        <p className="text-zinc-400 text-sm">Registrar y consultar movimientos de inventario</p>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* ── FORMULARIO */}
        <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
          <h2 className="text-base font-semibold text-white mb-4">Nuevo movimiento</h2>
          <form action={crearMovimiento} className="space-y-3">

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Tipo *</label>
              <select name="tipo_movimiento" required
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Seleccionar…</option>
                {(tipos ?? []).map(t => <option key={t.codigo} value={t.codigo}>{t.codigo} — {t.descripcion}</option>)}
                {(!tipos || !tipos.length) && (
                  <>
                    <option value="ENTRADA">ENTRADA</option>
                    <option value="SALIDA">SALIDA</option>
                    <option value="TRASLADO">TRASLADO</option>
                    <option value="AJUSTE_ENTRADA">AJUSTE ENTRADA</option>
                    <option value="AJUSTE_SALIDA">AJUSTE SALIDA</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Referencia *</label>
              <select name="referencia" required
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Seleccionar producto…</option>
                {(productos ?? []).map(p => <option key={p.referencia} value={p.referencia}>{p.referencia} — {p.descripcion}</option>)}
              </select>
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Cantidad *</label>
              <input name="cantidad" type="number" step="any" min="0.001" required
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Ubicación origen</label>
              <select name="ubicacion_origen"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">— ninguna —</option>
                {(ubicaciones ?? []).map(u => <option key={u.codigo} value={u.codigo}>{u.codigo} — {u.nombre}</option>)}
              </select>
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Ubicación destino</label>
              <select name="ubicacion_destino"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">— ninguna —</option>
                {(ubicaciones ?? []).map(u => <option key={u.codigo} value={u.codigo}>{u.codigo} — {u.nombre}</option>)}
              </select>
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Proyecto</label>
              <select name="proyecto_id"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">— ninguno —</option>
                {(proyectos ?? []).map(p => <option key={p.id_proyecto} value={p.id_proyecto}>{p.id_proyecto} — {p.nombre}</option>)}
              </select>
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Fecha *</label>
              <FechaHoyInput name="fecha" required
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
            </div>

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
              <textarea name="context" rows={2}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-none" />
            </div>

            <button type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm transition-colors">
              Registrar movimiento
            </button>
          </form>
        </div>

        {/* ── TABLA */}
        <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
          <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Historial</h2>
            <span className="text-xs text-zinc-500">Últimos 50</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-400 border-b border-zinc-800 text-xs">
                  <th className="text-left px-4 py-3">Fecha</th>
                  <th className="text-left px-4 py-3">Tipo</th>
                  <th className="text-left px-4 py-3">Referencia</th>
                  <th className="text-right px-4 py-3">Cantidad</th>
                  <th className="text-left px-4 py-3">Origen</th>
                  <th className="text-left px-4 py-3">Destino</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {(movimientos ?? []).map(m => (
                  <tr key={m.id_evento} className="hover:bg-zinc-900 transition-colors">
                    <td className="px-4 py-2 text-zinc-400 text-xs">{m.fecha}</td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${tiposColor[m.tipo_movimiento] ?? 'bg-zinc-800 text-zinc-300'}`}>
                        {m.tipo_movimiento}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <Link href={`/productos/${encodeURIComponent(m.referencia)}`}
                        className="font-mono text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                        {m.referencia}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right text-white font-semibold">{Number(m.cantidad).toLocaleString()}</td>
                    <td className="px-4 py-2 text-zinc-400 text-xs">{m.ubicacion_origen ?? '—'}</td>
                    <td className="px-4 py-2 text-zinc-400 text-xs">{m.ubicacion_destino ?? '—'}</td>
                  </tr>
                ))}
                {(!movimientos || movimientos.length === 0) && (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-zinc-500">Sin movimientos registrados</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
