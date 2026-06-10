'use client'
import { useState } from 'react'
import Link from 'next/link'

/* ─── Tipos ─────────────────────────────────────────────────────────────── */
interface InvRow {
  referencia: string
  descripcion?: string
  cantidad_total?: number
  cantidad_reservada?: number
  cantidad_disponible?: number
  unidad_medida?: string
}

interface UbicRow {
  ubicacion: string
  nombre_ubicacion?: string
  referencia: string
  descripcion?: string
  estado?: string
  cantidad?: number
}

interface MovRow {
  tipo_movimiento: string
  cantidad: number
  fecha: string
}

interface Props {
  inv: InvRow[]
  porUbicacion: UbicRow[]
  movs: MovRow[]
  reservasActivas: number
  pedidosPendientes: number
  tabInicial?: string
}

const TABS = [
  { id: 'resumen',     label: '📦 Inventario General' },
  { id: 'ubicaciones', label: '📍 Por Ubicación'       },
  { id: 'reportes',   label: '📊 Resumen'             },
]

/* ─── Componente principal ──────────────────────────────────────────────── */
export default function InventarioTabs({
  inv, porUbicacion, movs, reservasActivas, pedidosPendientes, tabInicial = 'resumen'
}: Props) {
  const [tab, setTab] = useState(tabInicial)

  const sinStock       = inv.filter(r => Number(r.cantidad_disponible) <= 0).length
  const totalMovs      = movs.length

  const porTipo: Record<string, number> = {}
  movs.forEach(m => {
    porTipo[m.tipo_movimiento] = (porTipo[m.tipo_movimiento] ?? 0) + 1
  })

  return (
    <div className="space-y-5">

      {/* ── Tabs ───────────────────────────────────────────────────────── */}
      <div className="flex gap-1 bg-zinc-900/60 p-1 rounded-xl w-fit border border-zinc-800">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
              tab === t.id
                ? 'bg-amber-500 text-black shadow'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Pestaña: Inventario General ─────────────────────────────────── */}
      {tab === 'resumen' && (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Resumen por producto</h2>
              <p className="text-xs text-zinc-500 mt-0.5">{inv.length} referencias en sistema</p>
            </div>
            <div className="flex gap-4 text-xs text-zinc-500">
              <span>Total: <span className="text-white font-medium">{inv.length}</span></span>
              <span>Sin stock: <span className={sinStock > 0 ? 'text-red-400 font-medium' : 'text-green-400 font-medium'}>{sinStock}</span></span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 border-b border-zinc-800 text-xs uppercase">
                  <th className="text-left px-5 py-3">Referencia</th>
                  <th className="text-left px-5 py-3">Descripción</th>
                  <th className="text-right px-5 py-3">Total</th>
                  <th className="text-right px-5 py-3">Reservado</th>
                  <th className="text-right px-5 py-3">Disponible</th>
                  <th className="text-left px-5 py-3">Unidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {inv.map((row, i) => (
                  <tr key={i} className="hover:bg-zinc-900/50 transition-colors">
                    <td className="px-5 py-2.5">
                      <Link href={`/productos/${encodeURIComponent(row.referencia)}`}
                        className="font-mono text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                        {row.referencia}
                      </Link>
                    </td>
                    <td className="px-5 py-2.5 text-zinc-300">{row.descripcion ?? '—'}</td>
                    <td className="px-5 py-2.5 text-right text-white">{Number(row.cantidad_total ?? 0).toLocaleString()}</td>
                    <td className="px-5 py-2.5 text-right text-yellow-400">{Number(row.cantidad_reservada ?? 0).toLocaleString()}</td>
                    <td className="px-5 py-2.5 text-right">
                      <span className={`font-semibold ${Number(row.cantidad_disponible) > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {Number(row.cantidad_disponible ?? 0).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-zinc-500">{row.unidad_medida ?? '—'}</td>
                  </tr>
                ))}
                {inv.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-zinc-600">Sin datos de inventario</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Pestaña: Por Ubicación ───────────────────────────────────────── */}
      {tab === 'ubicaciones' && (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white">Stock por ubicación</h2>
            <p className="text-xs text-zinc-500 mt-0.5">{porUbicacion.length} registros</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 border-b border-zinc-800 text-xs uppercase">
                  <th className="text-left px-5 py-3">Ubicación</th>
                  <th className="text-left px-5 py-3">Nombre</th>
                  <th className="text-left px-5 py-3">Referencia</th>
                  <th className="text-left px-5 py-3">Descripción</th>
                  <th className="text-left px-5 py-3">Estado</th>
                  <th className="text-right px-5 py-3">Cantidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {porUbicacion.map((row, i) => (
                  <tr key={i} className="hover:bg-zinc-900/50 transition-colors">
                    <td className="px-5 py-2.5 font-mono text-blue-400">{row.ubicacion}</td>
                    <td className="px-5 py-2.5 text-zinc-400">{row.nombre_ubicacion ?? '—'}</td>
                    <td className="px-5 py-2.5">
                      <Link href={`/productos/${encodeURIComponent(row.referencia)}`}
                        className="font-mono text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                        {row.referencia}
                      </Link>
                    </td>
                    <td className="px-5 py-2.5 text-zinc-300">{row.descripcion ?? '—'}</td>
                    <td className="px-5 py-2.5">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                        {row.estado ?? '—'}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-right text-white font-semibold">
                      {Number(row.cantidad ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
                {porUbicacion.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-zinc-600">Sin datos por ubicación</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Pestaña: Reportes ────────────────────────────────────────────── */}
      {tab === 'reportes' && (
        <div className="space-y-5">

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Referencias activas',  value: inv.length,         color: 'text-white'         },
              { label: 'Sin stock disponible', value: sinStock,            color: sinStock > 0 ? 'text-red-400' : 'text-green-400' },
              { label: 'Reservas activas',     value: reservasActivas,     color: 'text-yellow-400'    },
              { label: 'Pedidos pendientes',   value: pedidosPendientes,   color: 'text-amber-400'     },
            ].map(k => (
              <div key={k.label} className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
                <p className={`text-3xl font-bold ${k.color}`}>{k.value}</p>
                <p className="text-zinc-500 text-sm mt-1">{k.label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-5">
            {/* Referencias sin stock */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-800">
                <h2 className="text-sm font-semibold text-white">Referencias sin stock disponible</h2>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-zinc-500 uppercase border-b border-zinc-800">
                    <th className="text-left px-5 py-2">Referencia</th>
                    <th className="text-left px-5 py-2">Descripción</th>
                    <th className="text-right px-5 py-2">Total</th>
                    <th className="text-right px-5 py-2">Reservado</th>
                    <th className="text-right px-5 py-2">Disponible</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {inv.filter(r => Number(r.cantidad_disponible) <= 0).map(r => (
                    <tr key={r.referencia} className="hover:bg-zinc-900/50">
                      <td className="px-5 py-2 font-mono text-amber-400">{r.referencia}</td>
                      <td className="px-5 py-2 text-zinc-400">{r.descripcion ?? '—'}</td>
                      <td className="px-5 py-2 text-right text-white">{Number(r.cantidad_total ?? 0).toLocaleString()}</td>
                      <td className="px-5 py-2 text-right text-yellow-400">{Number(r.cantidad_reservada ?? 0).toLocaleString()}</td>
                      <td className="px-5 py-2 text-right text-red-400 font-semibold">{Number(r.cantidad_disponible ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                  {!inv.some(r => Number(r.cantidad_disponible) <= 0) && (
                    <tr><td colSpan={5} className="px-5 py-8 text-center text-zinc-600">Todo el inventario tiene stock disponible ✓</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Movimientos por tipo */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Movimientos por tipo</h2>
                <p className="text-zinc-500 text-xs mt-0.5">Últimos {totalMovs} movimientos</p>
              </div>
              <div className="space-y-3">
                {Object.entries(porTipo).sort((a, b) => b[1] - a[1]).map(([tipo, count]) => {
                  const pct = totalMovs > 0 ? Math.round((count / totalMovs) * 100) : 0
                  return (
                    <div key={tipo}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-zinc-300 text-xs capitalize">{tipo.toLowerCase().replace(/_/g, ' ')}</span>
                        <span className="text-zinc-500 text-xs">{count} · {pct}%</span>
                      </div>
                      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
                {Object.keys(porTipo).length === 0 && (
                  <p className="text-zinc-600 text-sm">Sin movimientos registrados</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
