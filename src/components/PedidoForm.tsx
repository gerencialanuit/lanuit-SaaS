'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { crearPedido } from '@/app/actions'
import RefAutocomplete, { type RefSuggestion } from '@/components/RefAutocomplete'
import { fechaHoy } from '@/lib/dates'

// ─── Tipos ───────────────────────────────────────────────────────────────────
type Suggestion = {
  referencia: string
  descripcion: string
  marca: string
  unidad_medida: string
  cantidad_disponible: number
}

type LineaItem = {
  id: string
  lineal: string
  referencia: string
  descripcion: string
  marca: string
  unidad_medida: string
  cantidad: string
  observaciones: string
  // estado UI
  stockDisponible: number | null
  suggestions: Suggestion[]
  showDropdown: boolean
  searching: boolean
  noEncontrado: boolean
}

function nuevaLinea(): LineaItem {
  return {
    id: Math.random().toString(36).slice(2),
    lineal: '',
    referencia: '',
    descripcion: '',
    marca: '',
    unidad_medida: 'UND',
    cantidad: '',
    observaciones: '',
    stockDisponible: null,
    suggestions: [],
    showDropdown: false,
    searching: false,
    noEncontrado: false,
  }
}

type CotizacionOpcion = {
  id: string
  numero_cotizacion: string
  nombre_proyecto: string
  estado: string
  comercial_solicita: string | null
  fecha_entrega_estimada: string | null
  cliente: { nombre: string } | null
}

type UbicacionOpcion = {
  id: string
  nombre: string
  ciudad: string | null
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function PedidoForm({
  cotizaciones = [],
  defaultCotizacionId = '',
}: {
  cotizaciones?: CotizacionOpcion[]
  defaultCotizacionId?: string
}) {
  const router  = useRouter()
  const [saving,         setSaving]         = useState(false)
  const [loadingLineas,  setLoadingLineas]  = useState(false)
  const [error,          setError]          = useState<string | null>(null)
  const [marcas,         setMarcas]         = useState<string[]>([])
  const [ubicaciones,    setUbicaciones]    = useState<UbicacionOpcion[]>([])

  // Cargar marcas disponibles al montar
  useEffect(() => {
    fetch('/api/marcas')
      .then(r => r.json())
      .then((data: string[]) => setMarcas(data))
      .catch(() => {})
  }, [])

  // Cargar ubicaciones (bodegas principales) al montar
  useEffect(() => {
    fetch('/api/ubicaciones')
      .then(r => r.json())
      .then((data: any[]) => {
        const BODEGAS_PERMITIDAS = ['bogotá', 'bogota', 'medellín', 'medellin']
        const bodegas = (data ?? []).filter(u =>
          u.permite_stock &&
          u.activo &&
          BODEGAS_PERMITIDAS.some(b => u.nombre?.toLowerCase().includes(b)) &&
          u.nombre?.toLowerCase().includes('principal')
        )
        setUbicaciones(bodegas.map(u => ({ id: u.id, nombre: u.nombre, ciudad: u.ciudad ?? null })))
      })
      .catch(() => {})
  }, [])

  // Auto-seleccionar cotización cuando se llega desde "Aprobar cotización"
  useEffect(() => {
    if (!defaultCotizacionId || cotizaciones.length === 0) return
    const cot = cotizaciones.find(c => c.id === defaultCotizacionId)
    if (!cot) return

    // Pre-llenar encabezado con datos de la cotización
    setHeader(h => ({
      ...h,
      cotizacion_id:           cot.id,
      nombre_proyecto:         cot.nombre_proyecto,
      comercial_solicita:      cot.comercial_solicita ?? '',
      fecha_planeada_entrega:  cot.fecha_entrega_estimada ?? h.fecha_planeada_entrega,
    }))

    // Cargar líneas de la cotización automáticamente
    setLoadingLineas(true)
    fetch(`/api/cotizacion-detalle?id=${cot.id}`)
      .then(r => r.json())
      .then((data: any[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setLineas(data.map((d: any) => ({
            id:              Math.random().toString(36).slice(2),
            lineal:          d.lineal          ?? '',
            referencia:      d.referencia      ?? '',
            descripcion:     d.descripcion     ?? '',
            marca:           d.marca           ?? '',
            unidad_medida:   d.unidad_medida   ?? 'UND',
            cantidad:        String(d.cantidad ?? ''),
            observaciones:   d.observaciones   ?? '',
            stockDisponible: d.stockDisponible ?? null,
            suggestions:     [],
            showDropdown:    false,
            searching:       false,
            noEncontrado:    false,
          })))
        }
      })
      .catch(() => {})
      .finally(() => setLoadingLineas(false))
  // Solo ejecutar una vez al montar, cuando cotizaciones ya estén disponibles
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultCotizacionId, cotizaciones.length])

  // Ciudades principales de Colombia
  const ciudadesCol = [
    'Medellín', 'Bogotá', 'Cali', 'Barranquilla', 'Cartagena',
    'Santa Marta', 'Cúcuta', 'Bucaramanga', 'Ibagué', 'Pereira',
    'Armenia', 'Manizales', 'Pasto', 'Popayán', 'Otra'
  ].sort()

  // Encabezado
  const [header, setHeader] = useState({
    nombre_proyecto:         '',
    cotizacion_id:           '',   // UUID de la cotización vinculada
    comercial_solicita:      '',
    fecha_solicitud:         fechaHoy(),
    fecha_planeada_entrega:  '',
    ciudad_entrega:          '',
    ubicacion_id:            '',   // UUID de la ubicación de destino
    persona_recibe:          '',
    numero_celular:          '',
    observaciones_entrega:   '',
  })

  // Líneas de detalle
  const [lineas, setLineas] = useState<LineaItem[]>([nuevaLinea()])

  // ── Helpers ──
  const updateHeader = (k: string, v: string) =>
    setHeader(h => ({ ...h, [k]: v }))

  const updateLinea = (id: string, k: keyof LineaItem, v: any) =>
    setLineas(ls => ls.map(l => l.id === id ? { ...l, [k]: v } : l))

  const agregarLinea = () => setLineas(ls => [...ls, nuevaLinea()])

  const eliminarLinea = (id: string) => {
    if (lineas.length === 1) return
    setLineas(ls => ls.filter(l => l.id !== id))
  }

  // ── Seleccionar referencia desde autocomplete ──
  const seleccionarRef = (lineaId: string, s: RefSuggestion) => {
    setLineas(ls => ls.map(l => l.id === lineaId ? {
      ...l,
      referencia:      s.referencia,
      descripcion:     s.descripcion     || l.descripcion,
      marca:           s.marca           || l.marca,
      unidad_medida:   s.unidad_medida   || 'UND',
      stockDisponible: s.cantidad_disponible,
      noEncontrado:    false,
      searching:       false,
    } : l))
    if (s.marca && !marcas.includes(s.marca)) setMarcas(prev => [...prev, s.marca].sort())
  }

  // ── Submit ──
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!header.nombre_proyecto.trim()) {
      setError('El nombre del proyecto es obligatorio'); return
    }
    if (!header.comercial_solicita.trim()) {
      setError('El comercial que solicita es obligatorio'); return
    }
    if (!header.fecha_planeada_entrega.trim()) {
      setError('La Fecha Planeada de Entrega es obligatoria'); return
    }
    if (!header.ubicacion_id) {
      setError('Debes seleccionar la ubicación de destino (bodega)'); return
    }

    const lineasValidas = lineas.filter(l => l.referencia.trim() && Number(l.cantidad) > 0)
    if (lineasValidas.length === 0) {
      setError('Agrega al menos una línea con referencia y cantidad válidas'); return
    }
    const refInvalida = lineas.find(l => l.referencia.trim() && l.noEncontrado)
    if (refInvalida) {
      setError(`La referencia "${refInvalida.referencia}" no existe en el Maestro. Créala primero.`); return
    }

    setSaving(true)
    try {
      const result = await crearPedido({
        nombre_proyecto:        header.nombre_proyecto,
        cotizacion_id:          header.cotizacion_id || undefined,
        comercial_solicita:     header.comercial_solicita,
        fecha_solicitud:        header.fecha_solicitud,
        fecha_planeada_entrega: header.fecha_planeada_entrega,
        ciudad_entrega:         header.ciudad_entrega,
        ubicacion_id:           header.ubicacion_id || undefined,
        persona_recibe:         header.persona_recibe,
        numero_celular:         header.numero_celular,
        observaciones_entrega:  header.observaciones_entrega,
        lineas: lineasValidas.map((l, i) => ({
          lineal:        l.lineal.trim() || undefined,
          referencia:    l.referencia.trim(),
          descripcion:   l.descripcion.trim() || undefined,
          marca:         l.marca.trim() || undefined,
          unidad_medida: l.unidad_medida,
          cantidad:      Number(l.cantidad),
          observaciones: l.observaciones.trim() || undefined,
          orden:         i,
        })),
      })
      router.push(`/ventas/pedidos/${result.id}?success=fsm-created`)
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar el pedido')
      setSaving(false)
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {/* ── Error global ── */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/40 rounded-lg px-4 py-3 text-sm text-red-400">
          ⚠️ {error}
        </div>
      )}

      {/* ── ENCABEZADO ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-white border-b border-zinc-800 pb-3">
          Datos del pedido
        </h2>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Nombre del proyecto *</label>
            <input value={header.nombre_proyecto}
              onChange={e => updateHeader('nombre_proyecto', e.target.value)}
              required placeholder="Ej: JUAN BECHARA"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">
              Cotización asociada <span className="text-zinc-600 font-normal">(solo aprobadas)</span>
            </label>
            <select
              value={header.cotizacion_id}
              onChange={async e => {
                const id = e.target.value
                const cot = cotizaciones.find(c => c.id === id)

                // Actualizar encabezado
                setHeader(h => ({
                  ...h,
                  cotizacion_id:           id,
                  nombre_proyecto:         cot ? cot.nombre_proyecto : h.nombre_proyecto,
                  comercial_solicita:      cot?.comercial_solicita ?? h.comercial_solicita,
                  fecha_planeada_entrega:  cot?.fecha_entrega_estimada ?? h.fecha_planeada_entrega,
                }))

                // Si se seleccionó una cotización, cargar sus líneas
                if (id) {
                  setLoadingLineas(true)
                  try {
                    const res  = await fetch(`/api/cotizacion-detalle?id=${id}`)
                    const data = await res.json()
                    if (Array.isArray(data) && data.length > 0) {
                      setLineas(data.map((d: any) => ({
                        id:              Math.random().toString(36).slice(2),
                        lineal:          d.lineal          ?? '',
                        referencia:      d.referencia      ?? '',
                        descripcion:     d.descripcion     ?? '',
                        marca:           d.marca           ?? '',
                        unidad_medida:   d.unidad_medida   ?? 'UND',
                        cantidad:        String(d.cantidad ?? ''),
                        observaciones:   d.observaciones   ?? '',
                        stockDisponible: d.stockDisponible ?? null,
                        suggestions:     [],
                        showDropdown:    false,
                        searching:       false,
                        noEncontrado:    false,
                      })))
                    }
                  } catch {
                    // Si falla, dejar las líneas actuales
                  } finally {
                    setLoadingLineas(false)
                  }
                } else {
                  // Sin cotización → resetear a una línea vacía
                  setLineas([nuevaLinea()])
                }
              }}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
              <option value="">— Sin cotización vinculada —</option>
              {cotizaciones.map(c => (
                <option key={c.id} value={c.id}>
                  {c.numero_cotizacion} · {c.nombre_proyecto}{c.cliente ? ` · ${c.cliente.nombre}` : ''} [{c.estado}]
                </option>
              ))}
            </select>
            {cotizaciones.length === 0 && (
              <p className="text-xs text-zinc-600 mt-1">No hay cotizaciones disponibles para vincular</p>
            )}
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Comercial que solicita *</label>
            <input value={header.comercial_solicita}
              onChange={e => updateHeader('comercial_solicita', e.target.value)}
              required placeholder="Nombre del comercial"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Ciudad de entrega</label>
            <input
              type="text"
              value={header.ciudad_entrega}
              onChange={e => updateHeader('ciudad_entrega', e.target.value)}
              placeholder="Buscar o escribir ciudad..."
              list="ciudades-list"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
            <datalist id="ciudades-list">
              {ciudadesCol.map(c => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Ubicación de destino</label>
            <select
              value={header.ubicacion_id}
              onChange={e => updateHeader('ubicacion_id', e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
              <option value="">— Seleccionar bodega —</option>
              {ubicaciones.map(u => (
                <option key={u.id} value={u.id}>
                  {u.nombre}{u.ciudad ? ` · ${u.ciudad}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Fecha de solicitud *</label>
            <input type="date" value={header.fecha_solicitud}
              onChange={e => updateHeader('fecha_solicitud', e.target.value)}
              required
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Fecha Planeada de Entrega *</label>
            <input type="date" value={header.fecha_planeada_entrega}
              onChange={e => updateHeader('fecha_planeada_entrega', e.target.value)}
              required
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Persona quien recibe</label>
            <input value={header.persona_recibe}
              onChange={e => updateHeader('persona_recibe', e.target.value)}
              placeholder="Nombre"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Número de celular</label>
            <input value={header.numero_celular}
              onChange={e => updateHeader('numero_celular', e.target.value)}
              placeholder="Celular de contacto"
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
          </div>
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Observaciones de entrega</label>
          <textarea value={header.observaciones_entrega}
            onChange={e => updateHeader('observaciones_entrega', e.target.value)}
            rows={2} placeholder="Indicaciones especiales de entrega..."
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 resize-none focus:outline-none focus:border-amber-500" />
        </div>
      </div>

      {/* ── LÍNEAS DE DETALLE ── */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-white">Referencias solicitadas</h2>
            {loadingLineas && (
              <span className="text-xs text-amber-400 animate-pulse">Cargando líneas de cotización…</span>
            )}
            {!loadingLineas && header.cotizacion_id && lineas.some(l => l.referencia) && (
              <span className="text-xs text-zinc-500">
                {lineas.filter(l => l.referencia).length} referencias importadas de la cotización
              </span>
            )}
          </div>
          <button type="button" onClick={agregarLinea}
            className="text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-400 px-3 py-1.5 rounded-lg transition-colors">
            + Agregar línea
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-zinc-500 uppercase border-b border-zinc-800">
                <th className="text-left pb-2 pr-2 w-16">Lineal</th>
                <th className="text-left pb-2 pr-2 w-44">Referencia *</th>
                <th className="text-left pb-2 pr-2">Descripción</th>
                <th className="text-left pb-2 pr-2 w-36">Marca</th>
                <th className="text-left pb-2 pr-2 w-16">Unidad</th>
                <th className="text-left pb-2 pr-2 w-20">Cantidad *</th>
                <th className="text-center pb-2 pr-2 w-24">Inventario</th>
                <th className="text-left pb-2 pr-2">Observaciones</th>
                <th className="pb-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {lineas.map((linea, idx) => (
                <tr key={linea.id} className="align-top">

                  {/* LINEAL */}
                  <td className="pt-2 pr-2">
                    <input value={linea.lineal}
                      onChange={e => updateLinea(linea.id, 'lineal', e.target.value)}
                      placeholder="L1"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
                  </td>

                  {/* REFERENCIA — autocomplete via portal */}
                  <td className="pt-2 pr-2">
                    <RefAutocomplete
                      value={linea.referencia}
                      noEncontrado={linea.noEncontrado}
                      searching={linea.searching}
                      placeholder="Buscar referencia…"
                      onChange={val => {
                        updateLinea(linea.id, 'referencia', val)
                        if (!val) updateLinea(linea.id, 'noEncontrado', false)
                      }}
                      onSelect={s => seleccionarRef(linea.id, s)}
                    />
                    {linea.noEncontrado && (
                      <p className="text-red-400 text-xs mt-0.5 px-1">No existe en Maestro</p>
                    )}
                  </td>

                  {/* DESCRIPCIÓN (auto-llenado) */}
                  <td className="pt-2 pr-2">
                    <input value={linea.descripcion}
                      onChange={e => updateLinea(linea.id, 'descripcion', e.target.value)}
                      placeholder="Se llena automático"
                      className="w-full bg-zinc-900/50 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-300 placeholder-gray-600 focus:outline-none focus:border-amber-500" />
                  </td>

                  {/* MARCA — auto desde ref + datalist desde maestro */}
                  <td className="pt-2 pr-2">
                    <input
                      list={`marcas-fsm-${idx}`}
                      value={linea.marca}
                      onChange={e => updateLinea(linea.id, 'marca', e.target.value)}
                      placeholder="Marca..."
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                    />
                    <datalist id={`marcas-fsm-${idx}`}>
                      {marcas.map(m => <option key={m} value={m} />)}
                    </datalist>
                  </td>

                  {/* UNIDAD */}
                  <td className="pt-2 pr-2">
                    <select value={linea.unidad_medida}
                      onChange={e => updateLinea(linea.id, 'unidad_medida', e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500">
                      <option>UND</option>
                      <option>ML</option>
                      <option>MT</option>
                      <option>KG</option>
                      <option>CJ</option>
                      <option>RLL</option>
                    </select>
                  </td>

                  {/* CANTIDAD */}
                  <td className="pt-2 pr-2">
                    <input type="number" min="0.001" step="any" value={linea.cantidad}
                      onChange={e => updateLinea(linea.id, 'cantidad', e.target.value)}
                      placeholder="0"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-amber-500 text-right" />
                  </td>

                  {/* INVENTARIO DISPONIBLE */}
                  <td className="pt-2 pr-2 text-center">
                    {linea.stockDisponible !== null ? (
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                        linea.stockDisponible > 0
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}>
                        {linea.stockDisponible > 0 ? `✓ ${linea.stockDisponible}` : '✗ 0'}
                      </span>
                    ) : (
                      <span className="text-zinc-500 text-xs">—</span>
                    )}
                  </td>

                  {/* OBSERVACIONES */}
                  <td className="pt-2 pr-2">
                    <input value={linea.observaciones}
                      onChange={e => updateLinea(linea.id, 'observaciones', e.target.value)}
                      placeholder="Nota opcional"
                      className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-amber-500" />
                  </td>

                  {/* ELIMINAR */}
                  <td className="pt-2 text-center">
                    <button type="button" onClick={() => eliminarLinea(linea.id)}
                      disabled={lineas.length === 1}
                      className="text-zinc-500 hover:text-red-400 disabled:opacity-20 disabled:cursor-not-allowed transition-colors text-base leading-none p-1">
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
          <button type="button" onClick={agregarLinea}
            className="text-xs text-amber-400 hover:text-amber-300 transition-colors">
            + Agregar otra línea
          </button>
          <span className="text-xs text-zinc-500">
            {lineas.filter(l => l.referencia && Number(l.cantidad) > 0).length} línea(s) válida(s)
          </span>
        </div>
      </div>

      {/* ── BOTONES ── */}
      <div className="flex items-center gap-3 justify-end">
        <a href="/ventas"
          className="px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 transition-colors">
          Cancelar
        </a>
        <button type="submit" disabled={saving}
          className="px-6 py-2 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/50 text-gray-900 transition-colors">
          {saving ? 'Guardando…' : '💾 Guardar pedido'}
        </button>
      </div>

    </form>
  )
}
