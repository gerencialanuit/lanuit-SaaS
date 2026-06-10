'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { TECNICOS, TIPOS_VISITA } from '@/lib/tecnicos'
import { crearVisitaTecnica } from '@/app/actions'

type Tercero    = { id: string; nombre: string; comercial?: string | null }
type Proyecto   = { id: string; nombre: string; cliente_id: string | null }
type Cotizacion = { id: string; numero_cotizacion: string; nombre_proyecto: string; cliente_id: string | null; estado: string }

interface Props {
  terceros:     Tercero[]
  proyectos:    Proyecto[]
  cotizaciones: Cotizacion[]
}

function localDateStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const inputCls = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 transition-colors'
const labelCls = 'block text-xs text-zinc-400 mb-1.5 font-medium'

export default function VisitaForm({ terceros, proyectos, cotizaciones }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error,      setError]     = useState<string | null>(null)
  const [clienteId,  setClienteId] = useState('')
  const [comercial,  setComercial] = useState('')
  const comercialMap = Object.fromEntries(terceros.map(t => [t.id, t.comercial ?? '']))

  // Filtrar proyectos y cotizaciones según cliente seleccionado
  const proyectosFiltrados    = proyectos.filter(p => !clienteId || p.cliente_id === clienteId)
  const cotizacionesFiltradas = cotizaciones.filter(c => !clienteId || c.cliente_id === clienteId)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)

    startTransition(async () => {
      try {
        await crearVisitaTecnica(fd)
        router.push('/ventas/visitas')
        router.refresh()
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Error al guardar la visita')
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-zinc-950 border border-zinc-800 rounded-xl p-6 space-y-5"
    >
      {/* ── Fecha y horario ───────────────────────────────────── */}
      <div>
        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3 font-semibold">
          Fecha y Horario
        </p>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Fecha de Visita *</label>
            <input
              name="fecha_visita"
              type="date"
              defaultValue={localDateStr()}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Hora Inicio</label>
            <input name="hora_inicio" type="time" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Hora Fin</label>
            <input name="hora_fin" type="time" className={inputCls} />
          </div>
        </div>
      </div>

      {/* ── Asignación técnica ────────────────────────────────── */}
      <div>
        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3 font-semibold">
          Asignación Técnica
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Técnico Asignado *</label>
            <select name="tecnico" required className={inputCls}>
              <option value="">Seleccionar técnico…</option>
              {TECNICOS.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Tipo de Visita *</label>
            <select name="tipo_visita" required className={inputCls}>
              {TIPOS_VISITA.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── Cliente y proyecto ────────────────────────────────── */}
      <div>
        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3 font-semibold">
          Cliente y Proyecto
        </p>
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Cliente *</label>
            <select
              name="cliente_id"
              required
              value={clienteId}
              onChange={e => {
                const id = e.target.value
                setClienteId(id)
                if (id && comercialMap[id]) setComercial(comercialMap[id])
              }}
              className={inputCls}
            >
              <option value="">Seleccionar cliente…</option>
              {terceros.map(t => (
                <option key={t.id} value={t.id}>{t.nombre}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Proyecto (opcional)</label>
              <select name="proyecto_id" className={inputCls}>
                <option value="">Sin proyecto</option>
                {proyectosFiltrados.map(p => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
              {clienteId && proyectosFiltrados.length === 0 && (
                <p className="text-[11px] text-zinc-600 mt-1">No hay proyectos activos para este cliente.</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Cotización vinculada (opcional)</label>
              <select name="cotizacion_id" className={inputCls}>
                <option value="">Sin cotización</option>
                {cotizacionesFiltradas.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.numero_cotizacion} — {c.nombre_proyecto}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ── Ubicación ─────────────────────────────────────────── */}
      <div>
        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3 font-semibold">
          Ubicación del Servicio
        </p>
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2">
            <label className={labelCls}>Dirección *</label>
            <input
              name="direccion"
              type="text"
              required
              placeholder="Calle 123 # 45-67"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Ciudad</label>
            <input
              name="ciudad"
              type="text"
              defaultValue="Bogotá"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* ── Detalle del trabajo ───────────────────────────────── */}
      <div>
        <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3 font-semibold">
          Detalle del Trabajo
        </p>
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Descripción del Trabajo *</label>
            <textarea
              name="descripcion"
              required
              rows={3}
              placeholder="Describe qué debe realizar el técnico durante la visita…"
              className={`${inputCls} resize-none`}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Comercial que Solicita *</label>
              <input
                name="comercial_solicita"
                type="text"
                required
                value={comercial}
                onChange={e => setComercial(e.target.value)}
                placeholder="Nombre del comercial"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Observaciones</label>
              <input
                name="observaciones"
                type="text"
                placeholder="Notas adicionales…"
                className={inputCls}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Error ─────────────────────────────────────────────── */}
      {error && (
        <div className="bg-red-900/30 border border-red-700/60 rounded-lg px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── Botones ───────────────────────────────────────────── */}
      <div className="flex gap-3 pt-2 border-t border-zinc-800">
        <button
          type="submit"
          disabled={pending}
          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-lg text-sm transition-colors"
        >
          {pending ? 'Guardando…' : '📅 Programar Visita'}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-lg text-sm transition-colors"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
