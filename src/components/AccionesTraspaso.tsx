'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  aprobarTraspaso,
  confirmarSalidaTraspaso,
  confirmarRecepcionTraspaso,
  cancelarTraspaso,
} from '@/app/actions'

type Props = {
  traspasoId: string
  estado:     string
  referencia: string
  cantidad:   number
}

export default function AccionesTraspaso({ traspasoId, estado, referencia, cantidad }: Props) {
  const router             = useRouter()
  const [isPending, start] = useTransition()
  const [error, setError]  = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Campos por acción
  const [persona, setPersona]       = useState('')
  const [observaciones, setObs]     = useState('')
  const [cancelMotivo, setCMotivo]  = useState('')
  const [showCancel, setShowCancel] = useState(false)

  function feedback(msg: string) {
    setSuccess(msg)
    setTimeout(() => { setSuccess(null); router.refresh() }, 1500)
  }

  async function handleAprobar() {
    setError(null)
    start(async () => {
      try {
        await aprobarTraspaso({ traspaso_id: traspasoId, aprobado_por: persona || undefined })
        feedback('Traspaso aprobado ✓')
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleSalida() {
    setError(null)
    start(async () => {
      try {
        await confirmarSalidaTraspaso({ traspaso_id: traspasoId, despachado_por: persona || undefined, observaciones: observaciones || undefined })
        feedback('Salida confirmada — mercancía en tránsito ✓')
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleRecepcion() {
    setError(null)
    start(async () => {
      try {
        await confirmarRecepcionTraspaso({ traspaso_id: traspasoId, recibido_por: persona || undefined, observaciones: observaciones || undefined })
        feedback('Recepción confirmada ✓')
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleCancelar() {
    setError(null)
    start(async () => {
      try {
        await cancelarTraspaso({ traspaso_id: traspasoId, motivo_cancel: cancelMotivo || undefined })
        feedback('Traspaso cancelado')
        router.push('/inventario/traspasos')
      } catch (e: any) { setError(e.message) }
    })
  }

  if (estado === 'Recibido' || estado === 'Cancelado') {
    return (
      <div className={`bg-zinc-950 border rounded-xl p-5 text-center ${estado === 'Recibido' ? 'border-green-500/20' : 'border-zinc-800'}`}>
        <p className={`text-2xl mb-2`}>{estado === 'Recibido' ? '✅' : '❌'}</p>
        <p className={`text-sm font-semibold ${estado === 'Recibido' ? 'text-green-400' : 'text-zinc-400'}`}>
          {estado === 'Recibido' ? 'Traspaso completado' : 'Traspaso cancelado'}
        </p>
      </div>
    )
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
      <h3 className="text-sm font-semibold text-white">
        {estado === 'Borrador'    && '✍️ Aprobar solicitud'}
        {estado === 'Aprobado'    && '📦 Confirmar salida de bodega'}
        {estado === 'En Tránsito' && '📍 Confirmar recepción'}
      </h3>

      {/* Campo persona */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
          {estado === 'Borrador'    ? 'Aprobado por'  :
           estado === 'Aprobado'    ? 'Despachado por' :
                                      'Recibido por'}
        </label>
        <input value={persona} onChange={e => setPersona(e.target.value)}
          placeholder="Nombre…"
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50"
        />
      </div>

      {/* Observaciones */}
      {estado !== 'Borrador' && (
        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Observaciones</label>
          <textarea value={observaciones} onChange={e => setObs(e.target.value)} rows={2}
            placeholder="Novedades, condición de la mercancía…"
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50 resize-none"
          />
        </div>
      )}

      {/* Mensajes */}
      {success && (
        <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">
          {success}
        </p>
      )}
      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Botones de acción principal */}
      <div className="space-y-2">
        {estado === 'Borrador' && (
          <button onClick={handleAprobar} disabled={isPending}
            className="w-full py-2.5 bg-blue-500 hover:bg-blue-400 text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-50">
            {isPending ? 'Procesando…' : '✓ Aprobar Traspaso'}
          </button>
        )}
        {estado === 'Aprobado' && (
          <button onClick={handleSalida} disabled={isPending}
            className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black text-sm font-bold rounded-lg transition-colors disabled:opacity-50">
            {isPending ? 'Procesando…' : '📦 Confirmar Salida de Bodega'}
          </button>
        )}
        {estado === 'En Tránsito' && (
          <button onClick={handleRecepcion} disabled={isPending}
            className="w-full py-2.5 bg-green-500 hover:bg-green-400 text-black text-sm font-bold rounded-lg transition-colors disabled:opacity-50">
            {isPending ? 'Procesando…' : '📍 Confirmar Recepción en Destino'}
          </button>
        )}
      </div>

      {/* Cancelar */}
      <div className="pt-2 border-t border-zinc-800">
        {!showCancel ? (
          <button onClick={() => setShowCancel(true)}
            className="w-full py-2 text-xs text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/40 rounded-lg transition-colors">
            Cancelar traspaso
          </button>
        ) : (
          <div className="space-y-2">
            <input value={cancelMotivo} onChange={e => setCMotivo(e.target.value)}
              placeholder="Motivo de cancelación…"
              className="w-full px-3 py-2 bg-zinc-900 border border-red-500/30 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowCancel(false)}
                className="flex-1 py-1.5 text-xs text-zinc-400 border border-zinc-700 rounded-lg hover:bg-zinc-800 transition-colors">
                No cancelar
              </button>
              <button onClick={handleCancelar} disabled={isPending}
                className="flex-1 py-1.5 text-xs text-red-400 border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50">
                {isPending ? 'Cancelando…' : 'Confirmar cancelación'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
