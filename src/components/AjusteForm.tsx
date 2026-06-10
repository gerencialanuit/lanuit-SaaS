'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearAjuste, aprobarAjuste, cancelarAjuste } from '@/app/actions'

const MOTIVOS_POSITIVO = [
  'Sobrante de conteo físico',
  'Devolución de cliente (ajuste)',
  'Recuperación de mercancía dañada',
  'Error de registro previo',
  'Ingreso no registrado',
  'Otro',
]

const MOTIVOS_NEGATIVO = [
  'Faltante de conteo físico',
  'Merma / deterioro',
  'Obsolescencia',
  'Daño en almacenamiento',
  'Hurto o pérdida',
  'Error de registro previo',
  'Muestra o cortesía',
  'Otro',
]

type Producto = {
  referencia:    string
  descripcion:   string | null
  unidad_medida: string | null
  costo_promedio?: number | null
  stock:          number
}

type Ubicacion = { codigo: string; nombre: string | null }

type Ajuste = {
  id:            string
  numero_ajuste: string
  estado:        string
  referencia:    string
  descripcion:   string | null
  cantidad:      number
  tipo:          string
  motivo:        string
  ubicacion:     string | null
  costo_unitario?: number | null
  solicitado_por?: string | null
  aprobado_por?:   string | null
  fecha_aprobacion?: string | null
  observaciones?:  string | null
  created_at:    string
}

type Props = {
  productos:    Producto[]
  ubicaciones:  Ubicacion[]
  ajustesPendientes: Ajuste[]
}

const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

export default function AjusteForm({ productos, ubicaciones, ajustesPendientes }: Props) {
  const router             = useRouter()
  const [isPending, start] = useTransition()
  const [showForm, setShowForm] = useState(false)
  const [error, setError]  = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Form state
  const [referencia,  setReferencia]  = useState('')
  const [tipo,        setTipo]        = useState<'POSITIVO' | 'NEGATIVO'>('NEGATIVO')
  const [cantidad,    setCantidad]    = useState('')
  const [motivo,      setMotivo]      = useState('')
  const [ubicacion,   setUbicacion]   = useState('')
  const [costo,       setCosto]       = useState('')
  const [solicitado,  setSolicitado]  = useState('')
  const [obs,         setObs]         = useState('')

  const prodSel   = productos.find(p => p.referencia === referencia)
  const motivos   = tipo === 'POSITIVO' ? MOTIVOS_POSITIVO : MOTIVOS_NEGATIVO

  function resetForm() {
    setReferencia(''); setTipo('NEGATIVO'); setCantidad(''); setMotivo(''); setUbicacion('')
    setCosto(''); setSolicitado(''); setObs(''); setShowForm(false); setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const cant = parseFloat(cantidad.replace(',', '.'))
    if (!referencia) return setError('Selecciona una referencia')
    if (!cant || cant <= 0) return setError('Cantidad inválida')
    if (!motivo) return setError('Selecciona un motivo')

    start(async () => {
      try {
        await crearAjuste({
          referencia,
          descripcion:    prodSel?.descripcion ?? undefined,
          cantidad:       cant,
          tipo,
          motivo,
          ubicacion:      ubicacion || undefined,
          costo_unitario: costo ? parseFloat(costo.replace(/\./g, '').replace(',', '.')) : undefined,
          solicitado_por: solicitado || undefined,
          observaciones:  obs || undefined,
        })
        setSuccess('Ajuste creado — pendiente de aprobación ✓')
        setTimeout(() => { setSuccess(null); router.refresh(); resetForm() }, 1500)
      } catch (e: any) { setError(e.message) }
    })
  }

  // Aprobar / cancelar un ajuste pendiente
  async function handleAprobar(id: string, aprobadoPor?: string) {
    start(async () => {
      try {
        await aprobarAjuste({ ajuste_id: id, aprobado_por: aprobadoPor })
        router.refresh()
      } catch (e: any) { setError(e.message) }
    })
  }

  async function handleCancelar(id: string) {
    if (!confirm('¿Cancelar este ajuste pendiente?')) return
    start(async () => {
      try {
        await cancelarAjuste({ ajuste_id: id })
        router.refresh()
      } catch (e: any) { setError(e.message) }
    })
  }

  return (
    <div className="space-y-4">

      {/* Ajustes pendientes de aprobación */}
      {ajustesPendientes.length > 0 && (
        <div className="bg-yellow-950/20 border border-yellow-500/20 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-yellow-500/20 flex items-center gap-2">
            <span>⏳</span>
            <h3 className="text-sm font-semibold text-yellow-400">
              {ajustesPendientes.length} ajuste{ajustesPendientes.length !== 1 ? 's' : ''} pendiente{ajustesPendientes.length !== 1 ? 's' : ''} de aprobación
            </h3>
          </div>
          <div className="divide-y divide-zinc-800/50">
            {ajustesPendientes.map(aj => (
              <div key={aj.id} className="px-4 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`text-lg ${aj.tipo === 'POSITIVO' ? '🟢' : '🔴'}`} />
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-zinc-300">{aj.numero_ajuste}</p>
                    <p className="text-[10px] text-zinc-400 mt-0.5 truncate">
                      {aj.tipo === 'POSITIVO' ? '+' : '-'}{Number(aj.cantidad).toLocaleString('es-CO')} · <span className="font-mono text-amber-400">{aj.referencia}</span> · {aj.motivo}
                    </p>
                    <p className="text-[10px] text-zinc-400">{fmtFecha(aj.created_at)} · por {aj.solicitado_por ?? '—'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => handleAprobar(aj.id, 'Administrador')} disabled={isPending}
                    className="px-3 py-1 text-xs text-green-400 border border-green-500/30 bg-green-500/10 hover:bg-green-500/20 rounded-lg transition-colors disabled:opacity-50">
                    ✓ Aprobar
                  </button>
                  <button onClick={() => handleCancelar(aj.id)} disabled={isPending}
                    className="px-3 py-1 text-xs text-red-400 border border-red-500/20 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50">
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Botón para abrir formulario */}
      {!showForm ? (
        <button onClick={() => setShowForm(true)}
          className="w-full py-3 border border-dashed border-zinc-700 hover:border-amber-500/50 rounded-xl text-sm text-zinc-400 hover:text-amber-400 transition-colors">
          + Registrar nuevo ajuste de inventario
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Nuevo ajuste de inventario</h3>

          {/* Tipo */}
          <div className="grid grid-cols-2 gap-2">
            {(['NEGATIVO', 'POSITIVO'] as const).map(t => (
              <button key={t} type="button"
                onClick={() => { setTipo(t); setMotivo('') }}
                className={`py-2.5 rounded-lg text-sm font-semibold transition-colors border ${
                  tipo === t
                    ? t === 'POSITIVO'
                      ? 'bg-green-500/20 border-green-500/50 text-green-400'
                      : 'bg-red-500/20 border-red-500/50 text-red-400'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-600'
                }`}>
                {t === 'POSITIVO' ? '↑ Ajuste positivo' : '↓ Ajuste negativo'}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-zinc-400 -mt-2">
            {tipo === 'POSITIVO' ? 'El stock aumentará con este ajuste (excedente, recuperación, corrección de faltante).' : 'El stock disminuirá con este ajuste (merma, daño, pérdida, corrección de sobrante).'}
          </p>

          {/* Referencia */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia *</label>
              <select value={referencia} onChange={e => setReferencia(e.target.value)} required
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                <option value="">Selecciona…</option>
                {productos.map(p => (
                  <option key={p.referencia} value={p.referencia}>
                    {p.referencia} (stock: {p.stock.toLocaleString('es-CO')})
                  </option>
                ))}
              </select>
              {prodSel && <p className="text-[10px] text-zinc-400 mt-0.5">{prodSel.descripcion ?? ''}</p>}
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Cantidad *</label>
              <input type="number" min="0.01" step="any" value={cantidad} onChange={e => setCantidad(e.target.value)} required
                placeholder="0"
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
              />
              {tipo === 'NEGATIVO' && prodSel && cantidad && Number(cantidad) > prodSel.stock && (
                <p className="text-[10px] text-orange-400 mt-0.5">⚠️ Supera stock actual ({prodSel.stock.toLocaleString('es-CO')})</p>
              )}
            </div>
          </div>

          {/* Motivo */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Motivo *</label>
              <select value={motivo} onChange={e => setMotivo(e.target.value)} required
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                <option value="">Selecciona causa…</option>
                {motivos.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Ubicación</label>
              <select value={ubicacion} onChange={e => setUbicacion(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                <option value="">Sin ubicación específica</option>
                {ubicaciones.map(u => <option key={u.codigo} value={u.codigo}>{u.codigo}{u.nombre ? ` — ${u.nombre}` : ''}</option>)}
              </select>
            </div>
          </div>

          {/* Costo unitario (solo para positivos) */}
          {tipo === 'POSITIVO' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
                  Costo unitario <span className="text-zinc-700">(para actualizar promedio)</span>
                </label>
                <input type="number" min="0" step="any" value={costo} onChange={e => setCosto(e.target.value)}
                  placeholder={prodSel?.costo_promedio?.toString() ?? '0'}
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
                />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Solicitado por</label>
                <input value={solicitado} onChange={e => setSolicitado(e.target.value)} placeholder="Nombre…"
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
              </div>
            </div>
          )}
          {tipo === 'NEGATIVO' && (
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Solicitado por</label>
              <input value={solicitado} onChange={e => setSolicitado(e.target.value)} placeholder="Nombre del solicitante…"
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
            </div>
          )}

          {/* Observaciones */}
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Observaciones / evidencia</label>
            <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2} placeholder="Describe la situación, número de ticket, evidencia fotográfica referenciada…"
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50 resize-none"
            />
          </div>

          {/* Mensajes */}
          {success && <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">{success}</p>}
          {error   && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

          {/* Botones */}
          <div className="flex justify-between items-center pt-1">
            <button type="button" onClick={resetForm}
              className="px-4 py-2 text-sm text-zinc-400 hover:text-white border border-zinc-700 rounded-lg transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={isPending}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-colors disabled:opacity-50 ${
                tipo === 'POSITIVO'
                  ? 'bg-green-500 hover:bg-green-400 text-black'
                  : 'bg-red-500 hover:bg-red-400 text-white'
              }`}>
              {isPending ? 'Guardando…' : `Solicitar Ajuste ${tipo === 'POSITIVO' ? 'Positivo' : 'Negativo'}`}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
