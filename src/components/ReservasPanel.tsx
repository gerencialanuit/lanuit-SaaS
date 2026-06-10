'use client'
import { useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import PrereservasInforme from './PrereservasInforme'
import { type PreReserva } from './PrereservasTabla'

// ── Tipos ──────────────────────────────────────────────────────────────────────
export type ReservaFSM = {
  id_reserva: string
  pedido_id:  string | null
  proyecto:   string | null
  producto:   string | null
  descripcion: string | null
  cantidad:   number
  estado:     string
  fecha:      string | null
  context:    string | null
  created_at: string
}

export type { PreReserva }

type Props = {
  reservasFSM:   ReservaFSM[]
  prereservas:   PreReserva[]
  fsmMap:        Record<string, string>
  // Para el formulario de nueva reserva FSM (children server)
  formSlot:      React.ReactNode
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function diasDesde(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime()
  return Math.floor(ms / (1000 * 60 * 60 * 24))
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  const dt = new Date(d)
  return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

// ── Tab Reservas FSM ───────────────────────────────────────────────────────────
function TabReservasFSM({
  reservas,
  fsmMap,
  formSlot,
}: {
  reservas:  ReservaFSM[]
  fsmMap:    Record<string, string>
  formSlot:  React.ReactNode
}) {
  const activas = reservas.filter(r => r.estado === 'ACTIVA').length

  return (
    <div className="grid grid-cols-3 gap-6">
      {/* Formulario */}
      <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
        {formSlot}
      </div>

      {/* Tabla */}
      <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
        <div className="flex items-center justify-between p-4 border-b border-zinc-800">
          <h2 className="text-base font-semibold text-white">Reservas FSM registradas</h2>
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg px-3 py-1.5 text-center">
            <span className="text-lg font-bold text-yellow-400">{activas}</span>
            <span className="text-xs text-zinc-500 ml-1.5">activas</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-400 border-b border-zinc-800 text-xs">
                <th className="text-left px-4 py-3">ID</th>
                <th className="text-left px-4 py-3">Pedido FSM</th>
                <th className="text-left px-4 py-3">Proyecto</th>
                <th className="text-left px-4 py-3">Producto</th>
                <th className="text-right px-4 py-3">Cantidad</th>
                <th className="text-center px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-center px-4 py-3">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {reservas.map(r => (
                <tr key={r.id_reserva} className="hover:bg-zinc-900/50 transition-colors">
                  <td className="px-4 py-2 font-mono text-[11px] text-zinc-500">{r.id_reserva}</td>
                  <td className="px-4 py-2 text-xs">
                    {r.pedido_id
                      ? <span className="font-mono text-amber-400">{fsmMap[r.pedido_id] ?? r.pedido_id}</span>
                      : <span className="text-zinc-500">—</span>}
                  </td>
                  <td className="px-4 py-2 text-blue-400 text-xs">{r.proyecto ?? '—'}</td>
                  <td className="px-4 py-2 text-xs">
                    <Link href={`/productos/${encodeURIComponent(r.producto ?? '')}`}
                      className="font-mono text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                      {r.producto}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-right text-white font-semibold">{Number(r.cantidad).toLocaleString()}</td>
                  <td className="px-4 py-2 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${r.estado === 'ACTIVA' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-zinc-800 text-zinc-400'}`}>
                      {r.estado}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-zinc-400 text-xs">{r.fecha ?? '—'}</td>
                  <td className="px-4 py-2 text-center">
                    {r.estado === 'ACTIVA' && (
                      <LiberarReservaFSMBtn idReserva={r.id_reserva} />
                    )}
                  </td>
                </tr>
              ))}
              {reservas.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-zinc-500">Sin reservas registradas</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ── Botón liberar reserva FSM (necesita form server action) ───────────────────
function LiberarReservaFSMBtn({ idReserva }: { idReserva: string }) {
  // Usa form action server-side para mantener el comportamiento original
  return (
    <form action="/api/liberar-reserva" method="POST" className="inline">
      <input type="hidden" name="id_reserva" value={idReserva} />
      <LiberarFSMClient idReserva={idReserva} />
    </form>
  )
}

function LiberarFSMClient({ idReserva }: { idReserva: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  async function handleLiberar() {
    const { liberarReserva } = await import('@/app/actions')
    const fd = new FormData()
    fd.set('id_reserva', idReserva)
    startTransition(async () => {
      await liberarReserva(fd)
      router.refresh()
    })
  }

  return (
    <button
      type="button"
      onClick={handleLiberar}
      disabled={pending}
      className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/40 transition-colors disabled:opacity-50">
      {pending ? '…' : 'Liberar'}
    </button>
  )
}

// ── Tab P-Reservas ─────────────────────────────────────────────────────────────
function TabPReservas({ prereservas }: { prereservas: PreReserva[] }) {
  return <PrereservasInforme prereservas={prereservas} />
}

// ── Componente principal ───────────────────────────────────────────────────────
export default function ReservasPanel({ reservasFSM, prereservas, fsmMap, formSlot }: Props) {
  const [tab, setTab] = useState<'fsm' | 'prereservas'>('fsm')

  const activasFSM  = reservasFSM.filter(r => r.estado === 'ACTIVA').length
  const activasPre  = prereservas.filter(p => p.estado === 'ACTIVA').length

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Reservas</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Bloqueo de inventario por pedido FSM y pre-reservas de cotizaciones</p>
      </div>

      {/* Pestañas */}
      <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit">
        {([
          { key: 'fsm',         label: '📦 Reservas FSM',  count: activasFSM },
          { key: 'prereservas', label: '🔒 P-Reservas',     count: activasPre },
        ] as const).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
              tab === t.key
                ? 'bg-amber-500 text-black shadow'
                : 'text-zinc-400 hover:text-white'
            }`}>
            {t.label}
            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
              tab === t.key ? 'bg-black/20 text-black' : 'bg-zinc-800 text-zinc-500'
            }`}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Contenido */}
      {tab === 'fsm' && (
        <TabReservasFSM reservas={reservasFSM} fsmMap={fsmMap} formSlot={formSlot} />
      )}
      {tab === 'prereservas' && (
        <TabPReservas prereservas={prereservas} />
      )}
    </div>
  )
}
