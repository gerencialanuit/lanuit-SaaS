'use client'
import { useState, useCallback, useRef, useEffect } from 'react'
import { crearTercero, actualizarTercero, toggleActivoTercero, crearProyecto } from '@/app/actions'
import FormTerceroModal, { TerceroCreado } from '@/components/FormTerceroModal'

const TIPOS = ['CLIENTE', 'PROVEEDOR', 'AMBOS', 'OTRO']
const TIPO_COLORS: Record<string, string> = {
  PROVEEDOR: 'bg-blue-500/15 text-blue-300 border-blue-500/20',
  CLIENTE:   'bg-green-500/15 text-green-300 border-green-500/20',
  AMBOS:     'bg-purple-500/15 text-purple-300 border-purple-500/20',
  OTRO:      'bg-zinc-700 text-zinc-300 border-zinc-600',
}
const ESTADOS_PROY = ['ACTIVO', 'COMPLETADO', 'PAUSADO', 'CANCELADO']

const INPUT_CLS = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500'

type Tercero = {
  id: string; id_tercero: string; tipo_tercero: string | null; nombre: string
  razon_social: string | null; documento: string | null; email: string | null
  telefono: string | null; ciudad: string | null; direccion: string | null
  contacto: string | null; comercial: string | null; activo: boolean
  origen_cliente: string | null; tipo_cliente: string | null
}

type OrigenLead  = { id: string; canal: string; subcanal: string; activo: boolean }
type TipoCliente = { id: string; nombre: string; activo: boolean }
type Ciudad      = { id: string; nombre: string; departamento: string | null; activo: boolean }

// ── Modal genérico ─────────────────────────────────────────────────────────
function Modal({ title, onClose, children, wide = false }: {
  title: string; onClose: () => void; children: React.ReactNode; wide?: boolean
}) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className={`bg-zinc-950 border border-zinc-700 rounded-xl w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} shadow-2xl max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-950">
          <h2 className="text-white font-semibold">{title}</h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Campo texto helper ─────────────────────────────────────────────────────
function Campo({ label, name, defaultValue, placeholder, required, type = 'text' }: {
  label: string; name: string; defaultValue?: string | null; placeholder?: string; required?: boolean; type?: string
}) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input name={name} type={type} defaultValue={defaultValue ?? ''} placeholder={placeholder}
        className={INPUT_CLS} />
    </div>
  )
}

// ── Combobox de ciudad ─────────────────────────────────────────────────────
function CiudadCombobox({ name, defaultValue, ciudades }: {
  name: string
  defaultValue: string | null
  ciudades: Ciudad[]
}) {
  const [query,  setQuery]  = useState(defaultValue ?? '')
  const [open,   setOpen]   = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const activas  = ciudades.filter(c => c.activo)
  const filtered = query.trim()
    ? activas.filter(c => c.nombre.toLowerCase().includes(query.toLowerCase()))
    : activas

  // Cierra al hacer clic fuera
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node))
        setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function seleccionar(nombre: string) {
    setQuery(nombre)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Campo oculto que envía el valor real al formulario */}
      <input type="hidden" name={name} value={query} />

      {/* Input visible con búsqueda */}
      <input
        type="text"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        placeholder="Escribe o selecciona una ciudad"
        autoComplete="off"
        className={INPUT_CLS}
      />

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl max-h-52 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-zinc-500 italic">Sin resultados</p>
          ) : (
            filtered.map(c => (
              <button
                key={c.id}
                type="button"
                onMouseDown={() => seleccionar(c.nombre)}
                className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-zinc-800 ${
                  c.nombre === query ? 'text-amber-400 font-semibold' : 'text-zinc-300'
                }`}>
                {c.nombre}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ── Formulario de Tercero ──────────────────────────────────────────────────
function FormTercero({
  t, onClose, onCreado, onSuccess, comerciales, ciudades, origenesLead, tiposCliente,
}: {
  t?: Tercero
  onClose: () => void
  onCreado?: (id: string, nombre: string, contacto: string | null, ciudad: string | null, direccion: string | null) => void
  onSuccess: () => void
  comerciales:  string[]
  ciudades:     Ciudad[]
  origenesLead: OrigenLead[]
  tiposCliente: TipoCliente[]
}) {
  const [error,   setError]   = useState('')
  const [loading, setLoading] = useState(false)

  // Agrupar orígenes por canal para el <optgroup>
  const canalMap: Record<string, OrigenLead[]> = {}
  origenesLead.filter(o => o.activo).forEach(o => {
    if (!canalMap[o.canal]) canalMap[o.canal] = []
    canalMap[o.canal].push(o)
  })

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError('')
    const fd = new FormData(e.currentTarget)
    try {
      if (t) {
        await actualizarTercero(fd)
        onSuccess()
      } else {
        const creado = await crearTercero(fd)
        onSuccess()
        onCreado?.(creado.id, creado.nombre, creado.contacto, creado.ciudad, creado.direccion)
      }
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {t && <input type="hidden" name="id" value={t.id} />}

      {/* Fila 1: Nombre comercial + Razón social */}
      <div className="grid grid-cols-2 gap-4">
        <Campo label="Nombre comercial" name="nombre"       defaultValue={t?.nombre}       placeholder="Empresa SAS" required />
        <Campo label="Razón social"     name="razon_social" defaultValue={t?.razon_social} placeholder="Empresa S.A.S." />
      </div>

      {/* Fila 2: Tipo de Tercero + NIT/Documento */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Tipo de Tercero <span className="text-red-400">*</span>
          </label>
          <select name="tipo_tercero" defaultValue={t?.tipo_tercero ?? 'CLIENTE'} required
            className={INPUT_CLS}>
            {TIPOS.map(tp => <option key={tp} value={tp}>{tp}</option>)}
          </select>
        </div>
        <Campo label="NIT / Documento" name="documento" defaultValue={t?.documento} placeholder="900.123.456-7" />
      </div>

      {/* Fila 3: Origen de Cliente + Tipo de Cliente */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Origen de Cliente <span className="text-red-400">*</span>
          </label>
          <select name="origen_cliente" defaultValue={t?.origen_cliente ?? ''} required
            className={INPUT_CLS}>
            <option value="" disabled>Selecciona un origen</option>
            {Object.entries(canalMap).map(([canal, items]) => (
              <optgroup key={canal} label={canal}>
                {items.map(o => (
                  <option key={o.id} value={o.subcanal}>{o.subcanal}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Tipo de Cliente <span className="text-red-400">*</span>
          </label>
          <select name="tipo_cliente" defaultValue={t?.tipo_cliente ?? ''} required
            className={INPUT_CLS}>
            <option value="" disabled>Selecciona un tipo</option>
            {tiposCliente.filter(tc => tc.activo).map(tc => (
              <option key={tc.id} value={tc.nombre}>{tc.nombre}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Fila 4: Ciudad + Contacto */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Ciudad <span className="text-red-400">*</span>
          </label>
          <CiudadCombobox name="ciudad" defaultValue={t?.ciudad ?? null} ciudades={ciudades} />
        </div>
        <Campo label="Contacto" name="contacto" defaultValue={t?.contacto} placeholder="Juan Pérez" />
      </div>

      {/* Fila 5: Email + Teléfono */}
      <div className="grid grid-cols-2 gap-4">
        <Campo label="Email"    name="email"    type="email" defaultValue={t?.email}    placeholder="contacto@empresa.com" />
        <Campo label="Teléfono" name="telefono"              defaultValue={t?.telefono} placeholder="+57 300 000 0000" />
      </div>

      {/* Dirección */}
      <Campo label="Dirección" name="direccion" defaultValue={t?.direccion} placeholder="Calle 123 # 45-67" />

      {/* Comercial asignado — obligatorio */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">
          Comercial asignado <span className="text-red-400">*</span>
        </label>
        <select name="comercial" defaultValue={t?.comercial ?? ''} required
          className={INPUT_CLS}>
          <option value="" disabled>Selecciona un comercial</option>
          {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {t && (
        <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
          <input type="hidden" name="activo" value="false" />
          <input type="checkbox" name="activo" value="true" defaultChecked={t.activo} className="accent-amber-500 w-4 h-4" />
          Activo
        </label>
      )}

      {error && (
        <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
      )}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">
          Cancelar
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50">
          {loading ? 'Guardando...' : t ? 'Guardar cambios' : 'Crear tercero'}
        </button>
      </div>
    </form>
  )
}

// ── Formulario de Proyecto (embebido dentro del modal de tercero) ──────────
const DATE_INPUT = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 [color-scheme:dark]"

function FormProyectoEmbebido({
  clienteId: clienteIdProp, clienteNombre: clienteNombreProp,
  contacto, ciudad, direccion, ciudades, comerciales, origenesLead, tiposCliente, onClose, onSuccess,
}: {
  clienteId:     string
  clienteNombre: string
  contacto:      string | null
  ciudad:        string | null
  direccion:     string | null
  ciudades:      Ciudad[]
  comerciales:   string[]
  origenesLead:  OrigenLead[]
  tiposCliente:  TipoCliente[]
  onClose:       () => void
  onSuccess:     () => void
}) {
  const [error,          setError]          = useState('')
  const [loading,        setLoading]        = useState(false)
  const [clienteId,      setClienteId]      = useState(clienteIdProp)
  const [clienteNombre,  setClienteNombre]  = useState(clienteNombreProp)
  const [creandoTercero, setCreandoTercero] = useState(false)

  function handleTerceroCreado(t: TerceroCreado) {
    setClienteId(t.id)
    setClienteNombre(t.nombre)
    setCreandoTercero(false)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError('')
    const fd = new FormData(e.currentTarget)
    try {
      await crearProyecto(fd)
      onSuccess()
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <input type="hidden" name="cliente_id" value={clienteId} />

      {/* Cliente pre-seleccionado + botón crear tercero */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-zinc-400">Tercero / Cliente</span>
          <button type="button" onClick={() => setCreandoTercero(true)}
            className="text-[10px] text-amber-400 hover:text-amber-300 font-medium transition-colors">
            + Crear Tercero
          </button>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
          <span className="text-amber-400 text-sm">👤</span>
          <span className="text-amber-300 text-sm font-medium">{clienteNombre}</span>
          <span className="text-zinc-500 text-xs ml-auto">Cliente pre-seleccionado</span>
        </div>
      </div>

      <Campo label="Nombre del proyecto" name="nombre" placeholder="Torre BD — Apto 502" required />

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Estado</label>
          <select name="estado" defaultValue="ACTIVO"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
            {ESTADOS_PROY.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <Campo label="Responsable" name="responsable" defaultValue={contacto} placeholder="Juan Pérez" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Ciudad</label>
          <CiudadCombobox name="ciudad" defaultValue={ciudad} ciudades={ciudades} />
        </div>
        <Campo label="Dirección" name="direccion" defaultValue={direccion} placeholder="Calle 123" />
      </div>

      {/* Comercial asignado — obligatorio */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">
          Comercial asignado <span className="text-red-400">*</span>
        </label>
        <select name="comercial" defaultValue="" required className={INPUT_CLS}>
          <option value="" disabled>Selecciona un comercial</option>
          {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Fecha inicio</label>
          <input name="fecha_inicio" type="date" className={DATE_INPUT} />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Fecha fin</label>
          <input name="fecha_fin" type="date" className={DATE_INPUT} />
        </div>
      </div>

      {error && (
        <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
      )}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">
          Omitir
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50">
          {loading ? 'Guardando...' : 'Crear proyecto'}
        </button>
      </div>
    </form>

    {/* Sub-modal: crear tercero */}
    {creandoTercero && (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[60] p-4">
        <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-950">
            <h2 className="text-white font-semibold">Nuevo Tercero</h2>
            <button onClick={() => setCreandoTercero(false)} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
          </div>
          <FormTerceroModal
            origenesLead={origenesLead}
            tiposCliente={tiposCliente}
            ciudades={ciudades}
            comerciales={comerciales}
            onClose={() => setCreandoTercero(false)}
            onCreado={handleTerceroCreado}
          />
        </div>
      </div>
    )}
    </>
  )
}

// ── Componente principal ───────────────────────────────────────────────────
export default function TercerosCliente({
  terceros: init,
  comerciales,
  ciudades,
  origenesLead,
  tiposCliente,
}: {
  terceros:     Tercero[]
  comerciales:  string[]
  ciudades:     Ciudad[]
  origenesLead: OrigenLead[]
  tiposCliente: TipoCliente[]
}) {
  const [terceros,  setTerceros]  = useState<Tercero[]>(init)
  const [busqueda,  setBusqueda]  = useState('')
  const [creando,   setCreando]   = useState(false)
  const [editando,  setEditando]  = useState<Tercero | null>(null)
  const [toggling,  setToggling]  = useState<string | null>(null)

  const [nuevoTercero,  setNuevoTercero]  = useState<{ id: string; nombre: string; contacto: string | null; ciudad: string | null; direccion: string | null } | null>(null)
  const [agregandoProy, setAgregandoProy] = useState(false)
  const [asignandoProy, setAsignandoProy] = useState<Tercero | null>(null)

  const recargar = useCallback(async () => {
    try {
      const res  = await fetch('/api/terceros', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setTerceros(data)
    } catch { /* silencioso */ }
  }, [])

  const filtrados = terceros.filter(t => {
    const q = busqueda.toLowerCase()
    return t.nombre.toLowerCase().includes(q) ||
      (t.razon_social  ?? '').toLowerCase().includes(q) ||
      (t.documento     ?? '').toLowerCase().includes(q) ||
      (t.ciudad        ?? '').toLowerCase().includes(q) ||
      (t.tipo_tercero  ?? '').toLowerCase().includes(q) ||
      (t.comercial     ?? '').toLowerCase().includes(q) ||
      (t.tipo_cliente  ?? '').toLowerCase().includes(q)
  })

  function handleSuccess() {
    setCreando(false)
    setEditando(null)
    recargar()
  }

  function handleCreado(id: string, nombre: string, contacto: string | null, ciudad: string | null, direccion: string | null) {
    setNuevoTercero({ id, nombre, contacto, ciudad, direccion })
  }

  function cerrarTodo() {
    setNuevoTercero(null)
    setAgregandoProy(false)
  }

  async function handleToggleActivo(t: Tercero) {
    setToggling(t.id)
    try {
      await toggleActivoTercero(t.id, !t.activo)
      setTerceros(prev => prev.map(x => x.id === t.id ? { ...x, activo: !t.activo } : x))
    } catch { /* silencioso */ } finally {
      setToggling(null)
    }
  }

  const formProps = { comerciales, ciudades, origenesLead, tiposCliente }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Terceros</h1>
            <p className="text-zinc-500 text-sm mt-0.5">{filtrados.length} de {terceros.length} terceros</p>
          </div>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
            + Nuevo tercero
          </button>
        </div>

        <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, documento, tipo, ciudad…"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500" />

        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
                <th className="text-left px-5 py-3">ID</th>
                <th className="text-left px-5 py-3">Nombre</th>
                <th className="text-left px-5 py-3">Tipo de Tercero</th>
                <th className="text-left px-5 py-3">Tipo de Cliente</th>
                <th className="text-left px-5 py-3">Origen</th>
                <th className="text-left px-5 py-3">Ciudad</th>
                <th className="text-left px-5 py-3">Comercial</th>
                <th className="text-center px-5 py-3">Estado</th>
                <th className="text-center px-5 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtrados.map(t => (
                <tr key={t.id} className="hover:bg-zinc-900/50 transition-colors group">
                  <td className="px-5 py-3 font-mono text-amber-400 text-xs">{t.id_tercero}</td>
                  <td className="px-5 py-3 text-white font-medium">
                    {t.nombre}
                    {t.razon_social && t.razon_social !== t.nombre && (
                      <p className="text-zinc-500 text-xs font-normal">{t.razon_social}</p>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded border text-xs font-medium ${TIPO_COLORS[t.tipo_tercero ?? ''] ?? 'bg-zinc-700 text-zinc-300 border-zinc-600'}`}>
                      {t.tipo_tercero ?? '—'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-zinc-400 text-xs">
                    {t.tipo_cliente ?? <span className="text-zinc-600">—</span>}
                  </td>
                  <td className="px-5 py-3 text-zinc-400 text-xs max-w-[140px] truncate" title={t.origen_cliente ?? ''}>
                    {t.origen_cliente ?? <span className="text-zinc-600">—</span>}
                  </td>
                  <td className="px-5 py-3 text-zinc-400">{t.ciudad ?? '—'}</td>
                  <td className="px-5 py-3">
                    {t.comercial
                      ? <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium">{t.comercial}</span>
                      : <span className="text-zinc-600 text-xs">Sin asignar</span>
                    }
                  </td>
                  <td className="px-5 py-3 text-center">
                    <button
                      onClick={() => handleToggleActivo(t)}
                      disabled={toggling === t.id}
                      className={`text-xs px-2 py-0.5 rounded-full transition-all cursor-pointer disabled:opacity-50 ${
                        t.activo
                          ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                          : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                      }`}>
                      {toggling === t.id ? '...' : t.activo ? 'Activo' : 'Inactivo'}
                    </button>
                  </td>
                  <td className="px-5 py-3 text-center">
                    <div className="flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                      <button onClick={() => setEditando(t)}
                        className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs transition-all">
                        ✏️ Editar
                      </button>
                      <button onClick={() => setAsignandoProy(t)}
                        className="text-zinc-500 hover:text-emerald-400 border border-zinc-700 hover:border-emerald-500/50 rounded px-2 py-1 text-xs transition-all whitespace-nowrap">
                        📌 Proyecto
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-zinc-600">
                    {busqueda ? `Sin resultados para "${busqueda}"` : 'Sin terceros'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nuevo Tercero */}
      {creando && (
        <Modal title="Nuevo tercero" onClose={() => setCreando(false)} wide>
          <FormTercero
            onClose={() => setCreando(false)}
            onSuccess={handleSuccess}
            onCreado={handleCreado}
            {...formProps}
          />
        </Modal>
      )}

      {/* Modal: Editar Tercero */}
      {editando && (
        <Modal title={`Editar — ${editando.nombre}`} onClose={() => setEditando(null)} wide>
          <FormTercero
            t={editando}
            onClose={() => setEditando(null)}
            onSuccess={handleSuccess}
            {...formProps}
          />
        </Modal>
      )}

      {/* Modal: ¿Agregar Proyecto? */}
      {nuevoTercero && !agregandoProy && (
        <Modal title="Tercero creado" onClose={cerrarTodo}>
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3 px-4 py-3 bg-green-500/10 border border-green-500/20 rounded-xl">
              <span className="text-2xl">✅</span>
              <div>
                <p className="text-green-400 font-semibold text-sm">{nuevoTercero.nombre}</p>
                <p className="text-zinc-400 text-xs mt-0.5">Tercero creado correctamente</p>
              </div>
            </div>
            <p className="text-zinc-300 text-sm text-center">¿Deseas crear un proyecto para este cliente?</p>
            <div className="flex gap-3">
              <button onClick={cerrarTodo}
                className="flex-1 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm transition-colors">
                No, volver a Terceros
              </button>
              <button onClick={() => setAgregandoProy(true)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors">
                Sí, crear proyecto
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Proyecto post-creación */}
      {nuevoTercero && agregandoProy && (
        <Modal title={`Nuevo proyecto — ${nuevoTercero.nombre}`} onClose={cerrarTodo} wide>
          <FormProyectoEmbebido
            clienteId={nuevoTercero.id}
            clienteNombre={nuevoTercero.nombre}
            contacto={nuevoTercero.contacto}
            ciudad={nuevoTercero.ciudad}
            direccion={nuevoTercero.direccion}
            ciudades={ciudades}
            comerciales={comerciales}
            origenesLead={origenesLead}
            tiposCliente={tiposCliente}
            onClose={cerrarTodo}
            onSuccess={() => { recargar(); cerrarTodo() }}
          />
        </Modal>
      )}

      {/* Modal: Asignar Proyecto desde fila */}
      {asignandoProy && (
        <Modal title={`Nuevo proyecto — ${asignandoProy.nombre}`} onClose={() => setAsignandoProy(null)} wide>
          <FormProyectoEmbebido
            clienteId={asignandoProy.id}
            clienteNombre={asignandoProy.nombre}
            contacto={asignandoProy.contacto}
            ciudad={asignandoProy.ciudad}
            direccion={asignandoProy.direccion}
            ciudades={ciudades}
            comerciales={comerciales}
            origenesLead={origenesLead}
            tiposCliente={tiposCliente}
            onClose={() => setAsignandoProy(null)}
            onSuccess={() => { recargar(); setAsignandoProy(null) }}
          />
        </Modal>
      )}
    </>
  )
}
