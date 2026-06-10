'use client'
import { useState, useRef, useEffect } from 'react'
import { crearTercero } from '@/app/actions'

// ── Tipos ─────────────────────────────────────────────────────────────────────
export type OrigenLead  = { id: string; canal: string; subcanal: string; activo: boolean }
export type TipoCliente = { id: string; nombre: string; activo: boolean }
export type Ciudad      = { id: string; nombre: string; departamento: string | null; activo: boolean }

export type TerceroCreado = {
  id:        string
  nombre:    string
  contacto:  string | null
  ciudad:    string | null
  direccion: string | null
  comercial: string | null
}

const TIPOS       = ['CLIENTE', 'PROVEEDOR', 'AMBOS', 'OTRO']
const INPUT_CLS   = 'w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500'

// ── Combobox de ciudad ────────────────────────────────────────────────────────
function CiudadCombobox({ name, ciudades }: { name: string; ciudades: Ciudad[] }) {
  const [query, setQuery] = useState('')
  const [open,  setOpen]  = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const activas  = ciudades.filter(c => c.activo)
  const filtered = query.trim()
    ? activas.filter(c => c.nombre.toLowerCase().includes(query.toLowerCase()))
    : activas

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div ref={ref} className="relative">
      <input type="hidden" name={name} value={query} />
      <input
        type="text" value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        placeholder="Escribe o selecciona una ciudad"
        autoComplete="off"
        className={INPUT_CLS}
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-[60] w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl max-h-44 overflow-y-auto">
          {filtered.map(c => (
            <button key={c.id} type="button"
              onMouseDown={() => { setQuery(c.nombre); setOpen(false) }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-zinc-800 transition-colors
                ${c.nombre === query ? 'text-amber-400 font-semibold' : 'text-zinc-300'}`}>
              {c.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function FormTerceroModal({
  origenesLead,
  tiposCliente,
  ciudades,
  comerciales,
  onClose,
  onCreado,
}: {
  origenesLead: OrigenLead[]
  tiposCliente: TipoCliente[]
  ciudades:     Ciudad[]
  comerciales:  string[]
  onClose:      () => void
  onCreado:     (t: TerceroCreado) => void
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
    try {
      const fd     = new FormData(e.currentTarget)
      const creado = await crearTercero(fd)
      onCreado({
        id:        creado.id,
        nombre:    creado.nombre,
        contacto:  creado.contacto,
        ciudad:    creado.ciudad,
        direccion: creado.direccion,
        comercial: fd.get('comercial') as string | null,
      })
    } catch (err: any) {
      setError(err.message ?? 'Error al crear tercero')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">

      {/* Nombre comercial + Razón social */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Nombre comercial <span className="text-red-400">*</span>
          </label>
          <input name="nombre" type="text" required placeholder="Empresa SAS"
            className={INPUT_CLS} />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Razón social</label>
          <input name="razon_social" type="text" placeholder="Empresa S.A.S."
            className={INPUT_CLS} />
        </div>
      </div>

      {/* Tipo de Tercero + NIT */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Tipo de Tercero <span className="text-red-400">*</span>
          </label>
          <select name="tipo_tercero" defaultValue="CLIENTE" required className={INPUT_CLS}>
            {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">NIT / Documento</label>
          <input name="documento" type="text" placeholder="900.123.456-7"
            className={INPUT_CLS} />
        </div>
      </div>

      {/* Origen de Cliente + Tipo de Cliente */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Origen de Cliente <span className="text-red-400">*</span>
          </label>
          <select name="origen_cliente" defaultValue="" required className={INPUT_CLS}>
            <option value="" disabled>Selecciona origen</option>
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
          <select name="tipo_cliente" defaultValue="" required className={INPUT_CLS}>
            <option value="" disabled>Selecciona tipo</option>
            {tiposCliente.filter(tc => tc.activo).map(tc => (
              <option key={tc.id} value={tc.nombre}>{tc.nombre}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Ciudad + Contacto */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Ciudad <span className="text-red-400">*</span>
          </label>
          <CiudadCombobox name="ciudad" ciudades={ciudades} />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Contacto</label>
          <input name="contacto" type="text" placeholder="Juan Pérez"
            className={INPUT_CLS} />
        </div>
      </div>

      {/* Email + Teléfono */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Email</label>
          <input name="email" type="email" placeholder="contacto@empresa.com"
            className={INPUT_CLS} />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Teléfono</label>
          <input name="telefono" type="text" placeholder="+57 300 000 0000"
            className={INPUT_CLS} />
        </div>
      </div>

      {/* Comercial — obligatorio */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">
          Comercial asignado <span className="text-red-400">*</span>
        </label>
        <select name="comercial" defaultValue="" required className={INPUT_CLS}>
          <option value="" disabled>Selecciona comercial</option>
          {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {error && (
        <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">
          Cancelar
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50">
          {loading ? 'Creando…' : 'Crear tercero'}
        </button>
      </div>
    </form>
  )
}
