'use client'
import { useState, useCallback } from 'react'
import { crearUbicacion, actualizarUbicacion } from '@/app/actions'

const TIPOS = ['BODEGA','SHOWROOM','TRANSITO','VIRTUAL','OTRO']
const TIPO_COLORS: Record<string,string> = {
  BODEGA:   'bg-blue-500/15 text-blue-300 border-blue-500/20',
  SHOWROOM: 'bg-purple-500/15 text-purple-300 border-purple-500/20',
  TRANSITO: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/20',
  VIRTUAL:  'bg-zinc-700 text-zinc-300 border-zinc-600',
  OTRO:     'bg-zinc-700 text-zinc-300 border-zinc-600',
}

type Ubicacion = {
  id: string; id_ubicacion: string; codigo: string; nombre: string
  descripcion: string|null; tipo_ubicacion: string|null; ciudad: string|null
  direccion: string|null; es_fisica: boolean; permite_stock: boolean; activo: boolean
}

function Modal({ title, onClose, children }: { title: string; onClose: ()=>void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <h2 className="text-white font-semibold">{title}</h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function CampoTexto({ label, name, defaultValue, placeholder, required }: any) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input name={name} defaultValue={defaultValue ?? ''} placeholder={placeholder}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
    </div>
  )
}

/* ── Formulario independiente ───────────────────────────────────────────── */
function FormUbicacion({ u, onClose, onSuccess }: { u?: Ubicacion; onClose: ()=>void; onSuccess: ()=>void }) {
  const [error,   setError]   = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError('')
    const fd = new FormData(e.currentTarget)
    try {
      if (u) { await actualizarUbicacion(fd) } else { await crearUbicacion(fd) }
      onSuccess()
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {u && <input type="hidden" name="id" value={u.id} />}

      <div className="grid grid-cols-2 gap-4">
        <CampoTexto label="Código" name="codigo" defaultValue={u?.codigo} placeholder="BGBO01" required />
        <CampoTexto label="Nombre" name="nombre" defaultValue={u?.nombre} placeholder="Bodega Bogotá - Principal" required />
      </div>
      <CampoTexto label="Descripción" name="descripcion" defaultValue={u?.descripcion} placeholder="Almacén principal en Bogotá" />
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Tipo <span className="text-red-400">*</span></label>
          <select name="tipo_ubicacion" defaultValue={u?.tipo_ubicacion ?? 'BODEGA'}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
            {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <CampoTexto label="Ciudad" name="ciudad" defaultValue={u?.ciudad} placeholder="Bogotá" />
      </div>
      <CampoTexto label="Dirección" name="direccion" defaultValue={u?.direccion} placeholder="Calle 123 # 45-67" />

      <div className="flex gap-6">
        <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
          <input type="hidden" name="permite_stock" value="false" />
          <input type="checkbox" name="permite_stock" value="true"
            defaultChecked={u?.permite_stock !== false} className="accent-amber-500 w-4 h-4" />
          Permite stock
        </label>
        {u && (
          <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
            <input type="hidden" name="activo" value="false" />
            <input type="checkbox" name="activo" value="true"
              defaultChecked={u.activo} className="accent-amber-500 w-4 h-4" />
            Activo
          </label>
        )}
      </div>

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
          {loading ? 'Guardando...' : u ? 'Guardar cambios' : 'Crear ubicación'}
        </button>
      </div>
    </form>
  )
}

/* ── Componente principal ───────────────────────────────────────────────── */
export default function UbicacionesCliente({ ubicaciones: init }: { ubicaciones: Ubicacion[] }) {
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>(init)
  const [busqueda,    setBusqueda]    = useState('')
  const [creando,     setCreando]     = useState(false)
  const [editando,    setEditando]    = useState<Ubicacion|null>(null)

  const recargar = useCallback(async () => {
    try {
      const res  = await fetch('/api/ubicaciones', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setUbicaciones(data)
    } catch { /* silencioso */ }
  }, [])

  const filtradas = ubicaciones.filter(u => {
    const q = busqueda.toLowerCase()
    return u.codigo.toLowerCase().includes(q) ||
      u.nombre.toLowerCase().includes(q) ||
      (u.ciudad ?? '').toLowerCase().includes(q) ||
      (u.tipo_ubicacion ?? '').toLowerCase().includes(q)
  })

  function handleSuccess() {
    setCreando(false)
    setEditando(null)
    recargar()
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Ubicaciones</h1>
            <p className="text-zinc-500 text-sm mt-0.5">{filtradas.length} de {ubicaciones.length} ubicaciones</p>
          </div>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
            + Nueva ubicación
          </button>
        </div>

        <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por código, nombre, tipo o ciudad…"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500" />

        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
                <th className="text-left px-5 py-3">Código</th>
                <th className="text-left px-5 py-3">Nombre</th>
                <th className="text-left px-5 py-3">Descripción</th>
                <th className="text-left px-5 py-3">Tipo</th>
                <th className="text-left px-5 py-3">Ciudad</th>
                <th className="text-left px-5 py-3">Dirección</th>
                <th className="text-center px-5 py-3">Permite stock</th>
                <th className="text-center px-5 py-3">Estado</th>
                <th className="text-center px-5 py-3">Editar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtradas.map(u => (
                <tr key={u.id} className="hover:bg-zinc-900/50 transition-colors group">
                  <td className="px-5 py-3 font-mono text-amber-400 font-medium">{u.codigo}</td>
                  <td className="px-5 py-3 text-white">{u.nombre}</td>
                  <td className="px-5 py-3 text-zinc-400 text-xs max-w-[200px] truncate" title={u.descripcion ?? ''}>{u.descripcion ?? '—'}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded border text-xs font-medium ${TIPO_COLORS[u.tipo_ubicacion ?? ''] ?? 'bg-zinc-700 text-zinc-300 border-zinc-600'}`}>
                      {u.tipo_ubicacion ?? '—'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-zinc-400">{u.ciudad ?? '—'}</td>
                  <td className="px-5 py-3 text-zinc-500 text-xs">{u.direccion ?? '—'}</td>
                  <td className="px-5 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.permite_stock ? 'bg-green-500/15 text-green-400' : 'bg-zinc-800 text-zinc-500'}`}>
                      {u.permite_stock ? 'Sí' : 'No'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.activo ? 'bg-green-500/15 text-green-400' : 'bg-zinc-800 text-zinc-500'}`}>
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-center">
                    <button onClick={() => setEditando(u)}
                      className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                      ✏️ Editar
                    </button>
                  </td>
                </tr>
              ))}
              {filtradas.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-zinc-600">
                    {busqueda ? `Sin resultados para "${busqueda}"` : 'Sin ubicaciones'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {creando && (
        <Modal title="Nueva ubicación" onClose={() => setCreando(false)}>
          <FormUbicacion onClose={() => setCreando(false)} onSuccess={handleSuccess} />
        </Modal>
      )}
      {editando && (
        <Modal title={`Editar — ${editando.codigo}`} onClose={() => setEditando(null)}>
          <FormUbicacion u={editando} onClose={() => setEditando(null)} onSuccess={handleSuccess} />
        </Modal>
      )}
    </>
  )
}
