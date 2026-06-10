'use client'
import Link from 'next/link'
import type { PreReserva } from './PrereservasTabla'

function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

function diasDesde(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime()
  return Math.floor(ms / (1000 * 60 * 60 * 24))
}

export default function PrereservasInforme({ prereservas }: { prereservas: PreReserva[] }) {
  const visibles = prereservas.filter(p => p.estado === 'ACTIVA' || p.estado === 'CONFIRMADA')

  // Agrupar por cotización
  const porCotizacion: Record<string, {
    cotizacion_id:     string
    cotizacion_numero: string
    cliente:           string
    proyecto:          string
    comercial:         string
    lineas:            PreReserva[]
    fecha_min:         string
  }> = {}

  for (const p of visibles) {
    if (!porCotizacion[p.cotizacion_id]) {
      const cot = p.cotizacion
      porCotizacion[p.cotizacion_id] = {
        cotizacion_id:     p.cotizacion_id,
        cotizacion_numero: cot?.numero_cotizacion ?? p.cotizacion_numero ?? p.cotizacion_id,
        cliente:           cot?.cliente?.nombre     ?? '—',
        proyecto:          cot?.nombre_proyecto     ?? '—',
        comercial:         cot?.comercial_solicita  ?? '—',
        lineas:            [],
        fecha_min:         p.created_at,
      }
    }
    porCotizacion[p.cotizacion_id].lineas.push(p)
    if (p.created_at < porCotizacion[p.cotizacion_id].fecha_min) {
      porCotizacion[p.cotizacion_id].fecha_min = p.created_at
    }
  }

  // Todas las cotizaciones con al menos una prereserva (ACTIVA o CONFIRMADA)
  const filas = Object.values(porCotizacion)

  // KPIs globales
  const totalCots     = filas.length
  const totalConfirm  = filas.reduce((s, g) => s + g.lineas.filter(l => l.estado === 'CONFIRMADA').length, 0)
  const totalUnidades = filas.reduce((s, g) =>
    s + g.lineas.reduce((x, l) => x + Number(l.cantidad), 0), 0)

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">Cotizaciones con P-Reserva</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-violet-400">{totalCots}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">Referencias confirmadas</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-amber-400">{totalConfirm}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">Unidades bloqueadas</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-white">{totalUnidades.toLocaleString()}</p>
        </div>
      </div>

      {filas.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center bg-zinc-950 rounded-xl border border-zinc-800">
          <div className="text-5xl mb-4">🔒</div>
          <p className="text-zinc-400 font-semibold">Sin pre-reservas activas</p>
          <p className="text-zinc-600 text-sm mt-1">
            Las p-reservas se generan automáticamente cuando una cotización pasa a estado Enviada o superior.
          </p>
        </div>
      ) : (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80">
                {['N° Cotización', 'Cliente', 'Proyecto', 'Comercial', 'Refs aprobadas', 'Unidades aprobadas', 'Estado bloqueo', 'Antigüedad', 'Ver detalle'].map(h => (
                  <th key={h} className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {filas.map(g => {
                const confirmadas = g.lineas.filter(l => l.estado === 'CONFIRMADA')
                const pendientes  = g.lineas.filter(l => l.estado === 'ACTIVA')
                const unidades    = confirmadas.reduce((s, l) => s + Number(l.cantidad), 0)
                const dias        = diasDesde(g.fecha_min)

                const esCompleta = pendientes.length === 0
                const esParcial  = confirmadas.length > 0 && pendientes.length > 0

                return (
                  <tr key={g.cotizacion_id} className="hover:bg-zinc-900/40 transition-colors">
                    {/* N° Cotización */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href={`/ventas/cotizaciones/${g.cotizacion_id}`}
                        className="font-mono text-xs font-bold text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                        {g.cotizacion_numero}
                      </Link>
                    </td>
                    {/* Cliente */}
                    <td className="px-4 py-3 max-w-[150px]">
                      <p className="text-zinc-200 text-sm font-medium truncate" title={g.cliente}>{g.cliente}</p>
                    </td>
                    {/* Proyecto */}
                    <td className="px-4 py-3 max-w-[160px]">
                      <p className="text-zinc-400 text-xs truncate" title={g.proyecto}>{g.proyecto}</p>
                    </td>
                    {/* Comercial */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-zinc-400 text-xs">{g.comercial}</p>
                    </td>
                    {/* Refs aprobadas */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono text-sm font-semibold text-green-400">{confirmadas.length}</span>
                      <span className="text-zinc-600 text-xs"> / {g.lineas.length} refs</span>
                    </td>
                    {/* Unidades aprobadas */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono text-sm font-semibold text-white">{unidades.toLocaleString()}</span>
                    </td>
                    {/* Estado bloqueo */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {esCompleta ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-500/15 text-green-400 border border-green-500/30">
                          Completa
                        </span>
                      ) : esParcial ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          Parcial ({pendientes.length} pend.)
                        </span>
                      ) : null}
                    </td>
                    {/* Antigüedad */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                        dias >= 30 ? 'bg-red-500/15 text-red-400 border-red-500/30' :
                        dias >= 15 ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                        'bg-zinc-800 text-zinc-400 border-zinc-700'
                      }`}>
                        {dias}d
                      </span>
                      <span className="text-zinc-600 text-[11px] ml-1.5">{fmtDate(g.fecha_min)}</span>
                    </td>
                    {/* Ver detalle */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href="/ventas/prereservas"
                        className="text-xs text-violet-400 hover:text-violet-300 hover:underline underline-offset-2 transition-colors">
                        Gestionar →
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
  )
}
