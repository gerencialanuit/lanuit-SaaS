'use client'
import { useState, useTransition } from 'react'
import { cambiarEstadoFactura, crearNotaCredito, crearNotaDebito, registrarPago } from '@/app/actions'
import { useRouter } from 'next/navigation'

type Props = {
  facturaId: string
  clienteId: string
  estado: string
  saldoPendiente: number
  totalNeto: number
}

const METODOS_PAGO = ['Transferencia bancaria', 'Cheque', 'Efectivo', 'PSE', 'Tarjeta débito', 'Tarjeta crédito', 'Nota crédito aplicada', 'Otro']
const MOTIVOS_NC   = ['Devolución', 'Descuento posterior', 'Anulación', 'Precio incorrecto', 'Otro'] as const
const MOTIVOS_ND   = ['Ajuste de precio', 'Intereses de mora', 'Gastos adicionales', 'Otro'] as const

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

export default function FacturaAccionesClient({ facturaId, clienteId, estado, saldoPendiente, totalNeto }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  // Modal activo: null | 'pago' | 'notaCredito' | 'notaDebito'
  const [modal, setModal] = useState<null | 'pago' | 'notaCredito' | 'notaDebito'>(null)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  // Pago
  const [montoPago, setMontoPago]       = useState(String(saldoPendiente > 0 ? saldoPendiente : 0))
  const [metodoPago, setMetodoPago]     = useState('Transferencia bancaria')
  const [refBancaria, setRefBancaria]   = useState('')
  const [banco, setBanco]               = useState('')
  const [rteFuenteCert, setRteFuente]   = useState('0')
  const [rteIvaCert, setRteIva]         = useState('0')
  const [rteIcaCert, setRteIca]         = useState('0')
  const [obsPago, setObsPago]           = useState('')

  // Nota crédito
  const [motivoNC, setMotivoNC]         = useState<typeof MOTIVOS_NC[number]>('Devolución')
  const [valorNC, setValorNC]           = useState('')
  const [descNC, setDescNC]             = useState('')

  // Nota débito
  const [motivoND, setMotivoND]         = useState<typeof MOTIVOS_ND[number]>('Ajuste de precio')
  const [valorND, setValorND]           = useState('')
  const [descND, setDescND]             = useState('')
  const [tasaMora, setTasaMora]         = useState('')
  const [diasMora, setDiasMora]         = useState('')

  function resetModal() { setModal(null); setError(''); setOk('') }

  async function handleEmitir() {
    setError('')
    startTransition(async () => {
      try {
        await cambiarEstadoFactura(facturaId, 'Emitida')
        router.refresh()
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handlePago() {
    setError('')
    const monto = parseFloat(montoPago.replace(/\./g, '').replace(',', '.'))
    if (!monto || monto <= 0) { setError('Monto inválido'); return }
    startTransition(async () => {
      try {
        const res = await registrarPago({
          cliente_id:        clienteId,
          monto_total:       monto,
          metodo_pago:       metodoPago,
          referencia_bancaria: refBancaria || undefined,
          banco:             banco || undefined,
          observaciones:     obsPago || undefined,
          distribuciones: [{
            factura_id:       facturaId,
            monto_aplicado:   monto,
            rte_fuente_cert:  parseFloat(rteFuenteCert) || 0,
            rte_iva_cert:     parseFloat(rteIvaCert) || 0,
            rte_ica_cert:     parseFloat(rteIcaCert) || 0,
          }],
        })
        setOk(`Pago registrado: ${res.numero_pago} · Recibo: ${res.numero_recibo}`)
        setTimeout(() => { resetModal(); router.refresh() }, 1800)
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleNotaCredito() {
    setError('')
    const valor = parseFloat(valorNC.replace(/\./g, '').replace(',', '.'))
    if (!valor || valor <= 0) { setError('Valor inválido'); return }
    startTransition(async () => {
      try {
        const res = await crearNotaCredito({ factura_id: facturaId, cliente_id: clienteId, motivo: motivoNC, descripcion: descNC || undefined, valor })
        setOk(`Nota crédito creada: ${res.numero_nota}`)
        setTimeout(() => { resetModal(); router.refresh() }, 1800)
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleNotaDebito() {
    setError('')
    const valor = parseFloat(valorND.replace(/\./g, '').replace(',', '.'))
    if (!valor || valor <= 0) { setError('Valor inválido'); return }
    startTransition(async () => {
      try {
        const res = await crearNotaDebito({
          factura_id: facturaId, cliente_id: clienteId, motivo: motivoND,
          descripcion: descND || undefined, valor,
          tasa_mora_pct: tasaMora ? parseFloat(tasaMora) : undefined,
          dias_mora: diasMora ? parseInt(diasMora) : undefined,
        })
        setOk(`Nota débito creada: ${res.numero_nota}`)
        setTimeout(() => { resetModal(); router.refresh() }, 1800)
      } catch (e: any) { setError(e.message) }
    })
  }

  const puedeEmitir   = estado === 'Borrador'
  const puedeAnular   = ['Emitida','Parcialmente Pagada','Vencida'].includes(estado)
  const puedePagar    = ['Emitida','Parcialmente Pagada','Vencida'].includes(estado) && saldoPendiente > 0
  const puedeNotas    = ['Emitida','Parcialmente Pagada','Pagada','Vencida'].includes(estado)

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {puedeEmitir && (
          <button
            onClick={handleEmitir}
            disabled={pending}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg text-sm transition-colors disabled:opacity-50"
          >
            Emitir Factura
          </button>
        )}
        {puedePagar && (
          <button
            onClick={() => setModal('pago')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg text-sm transition-colors"
          >
            💳 Registrar Pago
          </button>
        )}
        {puedeNotas && (
          <>
            <button
              onClick={() => setModal('notaCredito')}
              className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors"
            >
              Nota Crédito
            </button>
            <button
              onClick={() => setModal('notaDebito')}
              className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors"
            >
              Nota Débito
            </button>
          </>
        )}
        {puedeAnular && (
          <button
            onClick={() => setModal('notaCredito')}
            className="px-3 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-400 rounded-lg text-sm transition-colors"
          >
            Anular
          </button>
        )}
      </div>

      {error && !modal && <p className="text-red-400 text-xs mt-1">{error}</p>}

      {/* ── Modal Pago ── */}
      {modal === 'pago' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Registrar Pago</h2>
            <p className="text-xs text-zinc-500">Saldo pendiente: <span className="text-amber-400 font-semibold">{fmtCOP(saldoPendiente)}</span></p>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Monto recibido *</label>
                <input type="number" value={montoPago} onChange={e => setMontoPago(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                  max={saldoPendiente} step="1000" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Método de pago *</label>
                <select value={metodoPago} onChange={e => setMetodoPago(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm">
                  {METODOS_PAGO.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Banco</label>
                  <input type="text" value={banco} onChange={e => setBanco(e.target.value)}
                    placeholder="Bancolombia…"
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Ref. bancaria</label>
                  <input type="text" value={refBancaria} onChange={e => setRefBancaria(e.target.value)}
                    placeholder="Nº transferencia"
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
              {/* Retenciones certificadas */}
              <div>
                <p className="text-xs text-zinc-500 mb-1.5">Retenciones certificadas por el cliente (si aplica)</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'RteFuente', val: rteFuenteCert, set: setRteFuente },
                    { label: 'RteIVA',    val: rteIvaCert,    set: setRteIva },
                    { label: 'RteICA',    val: rteIcaCert,    set: setRteIca },
                  ].map(r => (
                    <div key={r.label}>
                      <label className="text-[10px] text-zinc-500 block mb-1">{r.label}</label>
                      <input type="number" value={r.val} onChange={e => r.set(e.target.value)}
                        step="1000" min="0"
                        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-white text-xs" />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Observaciones</label>
                <input type="text" value={obsPago} onChange={e => setObsPago(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>

            {error && <p className="text-red-400 text-xs">{error}</p>}
            {ok    && <p className="text-emerald-400 text-xs">{ok}</p>}

            <div className="flex gap-3 pt-2">
              <button onClick={resetModal} className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={handlePago} disabled={pending}
                className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg text-sm disabled:opacity-50">
                {pending ? 'Guardando…' : 'Confirmar Pago'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Nota Crédito ── */}
      {modal === 'notaCredito' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Nota Crédito</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Motivo *</label>
                <select value={motivoNC} onChange={e => setMotivoNC(e.target.value as any)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm">
                  {MOTIVOS_NC.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Valor *</label>
                <input type="number" value={valorNC} onChange={e => setValorNC(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                  placeholder="0" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Descripción</label>
                <textarea value={descNC} onChange={e => setDescNC(e.target.value)} rows={2}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm resize-none" />
              </div>
              {motivoNC === 'Anulación' && (
                <p className="text-amber-400 text-xs bg-amber-500/10 rounded px-3 py-2">
                  ⚠ Esto cambiará el estado de la factura a <strong>Anulada</strong>
                </p>
              )}
            </div>
            {error && <p className="text-red-400 text-xs">{error}</p>}
            {ok    && <p className="text-emerald-400 text-xs">{ok}</p>}
            <div className="flex gap-3 pt-2">
              <button onClick={resetModal} className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={handleNotaCredito} disabled={pending}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg text-sm disabled:opacity-50">
                {pending ? 'Guardando…' : 'Crear Nota Crédito'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Nota Débito ── */}
      {modal === 'notaDebito' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Nota Débito</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Motivo *</label>
                <select value={motivoND} onChange={e => setMotivoND(e.target.value as any)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm">
                  {MOTIVOS_ND.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Valor *</label>
                <input type="number" value={valorND} onChange={e => setValorND(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" placeholder="0" />
              </div>
              {motivoND === 'Intereses de mora' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Tasa mora (%)</label>
                    <input type="number" value={tasaMora} onChange={e => setTasaMora(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" placeholder="1.5" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Días mora</label>
                    <input type="number" value={diasMora} onChange={e => setDiasMora(e.target.value)}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" placeholder="30" />
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Descripción</label>
                <textarea value={descND} onChange={e => setDescND(e.target.value)} rows={2}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm resize-none" />
              </div>
            </div>
            {error && <p className="text-red-400 text-xs">{error}</p>}
            {ok    && <p className="text-emerald-400 text-xs">{ok}</p>}
            <div className="flex gap-3 pt-2">
              <button onClick={resetModal} className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={handleNotaDebito} disabled={pending}
                className="flex-1 py-2 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-lg text-sm disabled:opacity-50">
                {pending ? 'Guardando…' : 'Crear Nota Débito'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
