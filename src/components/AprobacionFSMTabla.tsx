'use client'
import { useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { aprobarPedidoAbastecimiento, rechazarPedidoAbastecimiento } from '@/app/actions'

// ── Tipos ──────────────────────────────────────────────────────────────────────
export type PedidoAbastecimiento = {
  id:                    string
  numero_fsm:            string
  nombre_proyecto:       string
  cotizacion_id:         string | null
  comercial_solicita:    string | null
  cliente_nombre:        string | null
  fecha_solicitud:       string | null
  fecha_planeada_entrega: string | null
  refs:                  number
  subtotal:              number
  estado:                string
}

type Props = {
  pedidos: PedidoAbastecimiento[]
}

// ── Helpers ────────────────────────────────────────────────────────────────────
const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('T')[0].split('-')
  return `${d}/${m}/${y}`
}

const ESTADO_FSM_STYLES: Record<string, string> = {
  'Pendiente':  'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'En proceso': 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Completado': 'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado':  'bg-red-500/20 text-red-400 border border-red-500/30',
}

// ── Motivos de rechazo (causas de abastecimiento) ─────────────────────────────
const MOTIVOS_RECHAZO = [
  'Stock insuficiente — ajustar cantidades',
  'Fecha de entrega no alcanzable — extender plazo',
  'Proveedor sin disponibilidad',
  'Requiere importación — extender plazo',
  'Producto discontinuado',
  'Presupuesto de compra excedido',
  'Referencia no existe en maestro',
  'Otro',
]

// ── Modal de rechazo ───────────────────────────────────────────────────────────
function ModalRechazo({
  pedido,
  onClose,
  onConfirm,
  loading,
}: {
  pedido:    PedidoAbastecimiento
  onClose:   () => void
  onConfirm: (motivo: string) => void
  loading:   boolean
}) {
  const [motivo, setMotivo] = useState('')
  const [otro,   setOtro]   = useState('')

  const motivoFinal = motivo === 'Otro' ? (otro.trim() || 'Sin motivo') : motivo

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md space-y-5 shadow-2xl">

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-white font-bold text-base">Rechazar pedido FSM</h3>
            <p className="text-zinc-500 text-xs mt-0.5 font-mono">{pedido.numero_fsm}</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-3 text-xs text-orange-300 leading-relaxed">
          El pedido quedará en estado <span className="font-semibold">Rechazado</span>. El comercial deberá ajustar la fecha planeada o las cantidades según la causa informada.
        </div>

        <div className="space-y-3">
          <label className="text-xs text-zinc-400 font-medium block">
            Causa del rechazo <span className="text-red-400">*</span>
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {MOTIVOS_RECHAZO.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMotivo(m)}
                className={`text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors border ${
                  motivo === m
                    ? 'bg-orange-500/15 border-orange-500/40 text-orange-300'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300'
                }`}>
                {m}
              </button>
            ))}
          </div>
          {motivo === 'Otro' && (
            <input
              type="text"
              value={otro}
              onChange={e => setOtro(e.target.value)}
              placeholder="Describe la causa…"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-orange-500"
            />
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            onClick={() => onConfirm(motivoFinal)}
            disabled={!motivo || loading}
            className="flex-1 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
            {loading ? 'Rechazando…' : '✕ Confirmar rechazo'}
          </button>
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Fila individual ────────────────────────────────────────────────────────────
function FilaPedido({ pedido }: { pedido: PedidoAbastecimiento }) {
  const router                          = useRouter()
  const [isPending, startTransition]    = useTransition()
  const [modalRechazo, setModalRechazo] = useState(false)
  const [error,        setError]        = useState('')
  const [accionando,   setAccionando]   = useState<'aprobar' | 'rechazar' | null>(null)

  async function handleAprobar() {
    setError('')
    setAccionando('aprobar')
    startTransition(async () => {
      try {
        await aprobarPedidoAbastecimiento(pedido.id)
        router.refresh()
      } catch (e: any) {
        setError(e.message ?? 'Error al aprobar')
      } finally {
        setAccionando(null)
      }
    })
  }

  async function handleRechazar(motivo: string) {
    setError('')
    setAccionando('rechazar')
    startTransition(async () => {
      try {
        await rechazarPedidoAbastecimiento(pedido.id, motivo)
        setModalRechazo(false)
        router.refresh()
      } catch (e: any) {
        setError(e.message ?? 'Error al rechazar')
      } finally {
        setAccionando(null)
      }
    })
  }

  const estadoBadge = ESTADO_FSM_STYLES[pedido.estado] ?? 'bg-zinc-800 text-zinc-400 border border-zinc-700'

  return (
    <>
      <tr className="border-b border-zinc-800/60 hover:bg-zinc-900/40 transition-colors">

        {/* FSM */}
        <td className="px-4 py-3 whitespace-nowrap">
          <Link
            href={`/ventas/pedidos/${pedido.id}`}
            className="font-mono font-bold text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 text-sm transition-colors">
            {pedido.numero_fsm}
          </Link>
        </td>

        {/* PROYECTO */}
        <td className="px-4 py-3 max-w-[200px]">
          <p className="text-zinc-200 text-sm truncate" title={pedido.nombre_proyecto}>
            {pedido.nombre_proyecto}
          </p>
        </td>

        {/* CLIENTE */}
        <td className="px-4 py-3 max-w-[160px]">
          <p className="text-zinc-400 text-xs truncate" title={pedido.cliente_nombre ?? ''}>
            {pedido.cliente_nombre ?? '—'}
          </p>
        </td>

        {/* COTIZACIÓN */}
        <td className="px-4 py-3 whitespace-nowrap">
          {pedido.cotizacion_id
            ? <Link href={`/ventas/cotizaciones/${pedido.cotizacion_id}`}
                className="font-mono text-amber-400/80 hover:text-amber-300 hover:underline underline-offset-2 text-xs transition-colors">
                {pedido.cotizacion_id.slice(0, 8)}
              </Link>
            : <span className="text-zinc-600 text-xs">—</span>}
        </td>

        {/* COMERCIAL */}
        <td className="px-4 py-3">
          <p className="text-zinc-400 text-xs whitespace-nowrap">{pedido.comercial_solicita ?? '—'}</p>
        </td>

        {/* F. SOLICITUD */}
        <td className="px-4 py-3 whitespace-nowrap">
          <p className="text-zinc-400 text-xs">{fmtFecha(pedido.fecha_solicitud)}</p>
        </td>

        {/* F. ENTREGA */}
        <td className="px-4 py-3 whitespace-nowrap">
          <p className={`text-xs font-medium ${pedido.fecha_planeada_entrega ? 'text-amber-300' : 'text-zinc-600'}`}>
            {fmtFecha(pedido.fecha_planeada_entrega)}
          </p>
        </td>

        {/* REFS */}
        <td className="px-4 py-3 text-center">
          <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full text-xs font-semibold">{pedido.refs}</span>
        </td>

        {/* SUBTOTAL */}
        <td className="px-4 py-3 text-right">
          {pedido.subtotal > 0
            ? <p className="text-white font-mono text-sm font-semibold">{fmtCOP(pedido.subtotal)}</p>
            : <p className="text-zinc-600 text-xs">—</p>}
        </td>

        {/* ACCIÓN */}
        <td className="px-4 py-3">
          {error && (
            <p className="text-red-400 text-[10px] mb-1">⚠ {error}</p>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={handleAprobar}
              disabled={isPending}
              title="Aprobar pedido FSM — abastecimiento puede comprometerse"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
              {accionando === 'aprobar' ? '…' : '✅ Aprobar'}
            </button>
            <button
              onClick={() => { setError(''); setModalRechazo(true) }}
              disabled={isPending}
              title="Rechazar — el comercial debe ajustar fecha o cantidades"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600/80 hover:bg-orange-600 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
              {accionando === 'rechazar' ? '…' : '✕ Rechazar'}
            </button>
          </div>
        </td>
      </tr>

      {/* Modal rechazo — portal para evitar anidamiento inválido dentro de tbody */}
      {modalRechazo && createPortal(
        <ModalRechazo
          pedido={pedido}
          onClose={() => setModalRechazo(false)}
          onConfirm={handleRechazar}
          loading={isPending && accionando === 'rechazar'}
        />,
        document.body
      )}
    </>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────
export default function AprobacionFSMTabla({ pedidos }: Props) {
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white">Pedidos FSM — Pendientes x Aprobar</h1>
          <p className="text-zinc-500 text-sm mt-0.5">
            Solicitudes de material esperando validación de abastecimiento
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 bg-orange-500/10 border border-orange-500/25 rounded-xl">
            <div className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
            <span className="text-orange-300 font-semibold text-sm">{pedidos.length}</span>
            <span className="text-zinc-500 text-xs">pendiente{pedidos.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </div>

      {/* Tabla */}
      {pedidos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">📦</div>
          <p className="text-zinc-400 font-semibold text-base">Sin pedidos pendientes</p>
          <p className="text-zinc-600 text-sm mt-1">
            No hay solicitudes FSM esperando aprobación de abastecimiento.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-950/50">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80">
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">FSM</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Proyecto</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Cliente</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Cotización</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Comercial</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">F. Solicitud</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">F. Entrega</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap text-center">Refs</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap text-right">Subtotal</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/40">
              {pedidos.map(p => (
                <FilaPedido key={p.id} pedido={p} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Nota informativa */}
      <div className="flex items-start gap-3 px-4 py-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs text-zinc-500">
        <span className="text-base shrink-0">ℹ️</span>
        <span>
          <span className="font-semibold text-zinc-400">Aprobar</span> confirma que abastecimiento puede comprometerse con el pedido tal como está.{' '}
          <span className="font-semibold text-zinc-400">Rechazar</span> devuelve el pedido al comercial para que ajuste la <span className="text-zinc-300">fecha planeada</span> o las <span className="text-zinc-300">cantidades</span> según la causa indicada.
        </span>
      </div>
    </div>
  )
}
