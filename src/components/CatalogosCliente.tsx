'use client'
import { useState } from 'react'
import {
  actualizarComercial, toggleActivoComercial,
  toggleActivoCiudad,
  actualizarMarca, toggleActivoMarca,
} from '@/app/actions'

type Comercial = { id: string; nombre: string; alias: string | null; cargo: string | null; telefono: string | null; activo: boolean }
type Ciudad    = { id: string; nombre: string; departamento: string | null; activo: boolean }
type Marca     = { id: string; nombre: string; pais_origen: string; moneda: string; margen: number | null; activo: boolean }

const MONEDAS_MARCA = ['USD', 'EUR', 'COP', 'GBP', 'CHF', 'SEK', 'DKK']

// ── Helpers ───────────────────────────────────────────────────────────────────
function ModalShell({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-bold text-lg">{titulo}</h3>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Tab Comerciales ───────────────────────────────────────────────────────────
function TabComerciales({ init }: { init: Comercial[] }) {
  const [lista,    setLista]    = useState<Comercial[]>(init)

  // Modal agregar
  const [modalAdd,  setModalAdd]  = useState(false)
  const [aNombre,   setANombre]   = useState('')
  const [aAlias,    setAAlias]    = useState('')
  const [aCargo,    setACargo]    = useState('')
  const [aTelefono, setATelefono] = useState('')
  const [aError,    setAError]    = useState('')
  const [aSaving,   setASaving]   = useState(false)

  // Modal editar
  const [editando,  setEditando]  = useState<Comercial | null>(null)
  const [eNombre,   setENombre]   = useState('')
  const [eAlias,    setEAlias]    = useState('')
  const [eCargo,    setECargo]    = useState('')
  const [eTelefono, setETelefono] = useState('')
  const [eError,    setEError]    = useState('')
  const [eSaving,   setESaving]   = useState(false)

  async function recargar() {
    try {
      const res  = await fetch('/api/comerciales', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setLista(data)
    } catch { /* silencioso */ }
  }

  function abrirAgregar() {
    setANombre(''); setAAlias(''); setACargo(''); setATelefono(''); setAError('')
    setModalAdd(true)
  }

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault()
    const n = aNombre.trim()
    if (!n) return
    setAError(''); setASaving(true)
    try {
      const res = await fetch('/api/comerciales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: n, alias: aAlias.trim() || null, cargo: aCargo.trim() || null, telefono: aTelefono.trim() || null }),
      })
      const data = await res.json()
      if (!res.ok) { setAError(data.error ?? 'Error al guardar'); return }
      setLista(prev => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setModalAdd(false)
    } catch (err: any) {
      setAError(err?.message || 'Error de red')
    } finally { setASaving(false) }
  }

  async function handleToggle(c: Comercial) {
    setLista(prev => prev.map(x => x.id === c.id ? { ...x, activo: !c.activo } : x))
    try { await toggleActivoComercial(c.id, !c.activo) }
    catch { await recargar() }
  }

  function abrirEditar(c: Comercial) {
    setEditando(c); setENombre(c.nombre); setEAlias(c.alias ?? ''); setECargo(c.cargo ?? ''); setETelefono(c.telefono ?? ''); setEError('')
  }

  async function handleGuardarEdicion(e: React.FormEvent) {
    e.preventDefault()
    if (!editando || !eNombre.trim()) return
    setEError(''); setESaving(true)
    try {
      await actualizarComercial(editando.id, eNombre, eAlias || null, eCargo || null, eTelefono || null)
      setLista(prev => prev.map(x => x.id === editando.id
        ? { ...x, nombre: eNombre, alias: eAlias || null, cargo: eCargo || null, telefono: eTelefono || null }
        : x
      ))
      setEditando(null)
    } catch (err: any) {
      setEError(err?.message || 'Error al guardar')
    } finally { setESaving(false) }
  }

  return (
    <div className="space-y-4">

      {/* Modal agregar */}
      {modalAdd && (
        <ModalShell titulo="Nuevo comercial" onClose={() => setModalAdd(false)}>
          <form onSubmit={handleAgregar} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-zinc-400 mb-1 block">Nombre *</label>
                <input autoFocus value={aNombre} onChange={e => setANombre(e.target.value)} required
                  placeholder="Nombre completo"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Alias <span className="text-zinc-600">(abreviatura)</span></label>
                <input value={aAlias} onChange={e => setAAlias(e.target.value)}
                  placeholder="Ej: CB"
                  maxLength={20}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Teléfono</label>
                <input value={aTelefono} onChange={e => setATelefono(e.target.value)}
                  placeholder="Ej: +57 300 000 0000"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-zinc-400 mb-1 block">Cargo</label>
                <input value={aCargo} onChange={e => setACargo(e.target.value)}
                  placeholder="Ej: Ejecutivo comercial"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {aError && <p className="text-red-400 text-sm">⚠ {aError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={aSaving || !aNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {aSaving ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setModalAdd(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal edición */}
      {editando && (
        <ModalShell titulo="Editar comercial" onClose={() => setEditando(null)}>
          <form onSubmit={handleGuardarEdicion} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-zinc-400 mb-1 block">Nombre *</label>
                <input value={eNombre} onChange={e => setENombre(e.target.value)} required
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Alias <span className="text-zinc-600">(abreviatura)</span></label>
                <input value={eAlias} onChange={e => setEAlias(e.target.value)}
                  placeholder="Ej: CB"
                  maxLength={20}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Teléfono</label>
                <input value={eTelefono} onChange={e => setETelefono(e.target.value)} placeholder="Ej: +57 300 000 0000"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-zinc-400 mb-1 block">Cargo</label>
                <input value={eCargo} onChange={e => setECargo(e.target.value)} placeholder="Ej: Ejecutivo comercial"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {eError && <p className="text-red-400 text-sm">⚠ {eError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={eSaving || !eNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {eSaving ? 'Guardando…' : 'Guardar cambios'}
              </button>
              <button type="button" onClick={() => setEditando(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Header con botón */}
      <div className="flex justify-end">
        <button onClick={abrirAgregar}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors">
          + Agregar comercial
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
              <th className="text-left px-5 py-3">Nombre</th>
              <th className="text-left px-5 py-3">Alias</th>
              <th className="text-left px-5 py-3">Cargo</th>
              <th className="text-left px-5 py-3">Teléfono</th>
              <th className="text-center px-5 py-3">Estado</th>
              <th className="text-center px-5 py-3">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {lista.map(c => (
              <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors group">
                <td className="px-5 py-3 text-white font-medium">{c.nombre}</td>
                <td className="px-5 py-3">
                  {c.alias
                    ? <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-xs font-mono font-semibold">{c.alias}</span>
                    : <span className="text-zinc-700 text-xs">—</span>
                  }
                </td>
                <td className="px-5 py-3 text-zinc-400 text-xs">{c.cargo ?? <span className="text-zinc-700">—</span>}</td>
                <td className="px-5 py-3 text-zinc-400 text-xs font-mono">{c.telefono ?? <span className="text-zinc-700">—</span>}</td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => handleToggle(c)}
                    className={`text-xs px-3 py-1 rounded-full transition-all cursor-pointer ${
                      c.activo
                        ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                        : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                    }`}>
                    {c.activo ? 'Activo' : 'Inactivo'}
                  </button>
                </td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => abrirEditar(c)}
                    className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                    ✏️ Editar
                  </button>
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-zinc-600">Sin comerciales registrados</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Tab Ciudades ──────────────────────────────────────────────────────────────
function TabCiudades({ init }: { init: Ciudad[] }) {
  const [lista,        setLista]        = useState<Ciudad[]>(init)
  const [busqueda,     setBusqueda]     = useState('')

  // Modal agregar
  const [modalAdd,     setModalAdd]     = useState(false)
  const [aNombre,      setANombre]      = useState('')
  const [aDpto,        setADpto]        = useState('')
  const [aError,       setAError]       = useState('')
  const [aSaving,      setASaving]      = useState(false)

  async function recargar() {
    try {
      const res  = await fetch('/api/ciudades', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setLista(data)
    } catch { /* silencioso */ }
  }

  function abrirAgregar() {
    setANombre(''); setADpto(''); setAError('')
    setModalAdd(true)
  }

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault()
    const n = aNombre.trim()
    if (!n) return
    setAError(''); setASaving(true)
    try {
      const res = await fetch('/api/ciudades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: n, departamento: aDpto.trim() || null }),
      })
      const data = await res.json()
      if (!res.ok) { setAError(data.error ?? 'Error al guardar'); return }
      setLista(prev => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setModalAdd(false)
    } catch (err: any) {
      setAError(err?.message || 'Error de red')
    } finally { setASaving(false) }
  }

  async function handleToggle(c: Ciudad) {
    setLista(prev => prev.map(x => x.id === c.id ? { ...x, activo: !c.activo } : x))
    try { await toggleActivoCiudad(c.id, !c.activo) }
    catch { await recargar() }
  }

  const filtradas = lista.filter(c =>
    c.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    (c.departamento ?? '').toLowerCase().includes(busqueda.toLowerCase())
  )

  return (
    <div className="space-y-4">

      {/* Modal agregar */}
      {modalAdd && (
        <ModalShell titulo="Nueva ciudad" onClose={() => setModalAdd(false)}>
          <form onSubmit={handleAgregar} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Ciudad *</label>
              <input autoFocus value={aNombre} onChange={e => setANombre(e.target.value)} required
                placeholder="Nombre de la ciudad"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Departamento</label>
              <input value={aDpto} onChange={e => setADpto(e.target.value)}
                placeholder="Ej: Cundinamarca"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>
            {aError && <p className="text-red-400 text-sm">⚠ {aError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={aSaving || !aNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {aSaving ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setModalAdd(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Header con botón */}
      <div className="flex items-center gap-3">
        <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por ciudad o departamento…"
          className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500" />
        <button onClick={abrirAgregar}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors whitespace-nowrap">
          + Agregar ciudad
        </button>
      </div>

      {/* Lista */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
              <th className="text-left px-5 py-3">Ciudad</th>
              <th className="text-left px-5 py-3">Departamento</th>
              <th className="text-center px-5 py-3">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {filtradas.map(c => (
              <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors">
                <td className="px-5 py-3 text-white font-medium">{c.nombre}</td>
                <td className="px-5 py-3 text-zinc-400">{c.departamento ?? '—'}</td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => handleToggle(c)}
                    className={`text-xs px-3 py-1 rounded-full transition-all cursor-pointer ${
                      c.activo
                        ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                        : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                    }`}>
                    {c.activo ? 'Activo' : 'Inactivo'}
                  </button>
                </td>
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr><td colSpan={3} className="px-5 py-10 text-center text-zinc-600">Sin ciudades</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Tab Marcas ────────────────────────────────────────────────────────────────
function TabMarcas({ init }: { init: Marca[] }) {
  const [lista,        setLista]        = useState<Marca[]>(init)
  const [busqueda,     setBusqueda]     = useState('')
  const [filtroMoneda, setFiltroMoneda] = useState('Todos')

  // Modal agregar
  const [modalAdd, setModalAdd] = useState(false)
  const [aNombre,  setANombre]  = useState('')
  const [aPais,    setAPais]    = useState('')
  const [aMoneda,  setAMoneda]  = useState('USD')
  const [aMargen,  setAMargen]  = useState('')
  const [aError,   setAError]   = useState('')
  const [aSaving,  setASaving]  = useState(false)

  // Modal editar
  const [editando, setEditando] = useState<Marca | null>(null)
  const [eNombre,  setENombre]  = useState('')
  const [ePais,    setEPais]    = useState('')
  const [eMoneda,  setEMoneda]  = useState('USD')
  const [eMargen,  setEMargen]  = useState('')
  const [eError,   setEError]   = useState('')
  const [eSaving,  setESaving]  = useState(false)

  async function recargar() {
    try {
      const res  = await fetch('/api/marcas-catalogo', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setLista(data)
    } catch { /* silencioso */ }
  }

  function abrirAgregar() {
    setANombre(''); setAPais(''); setAMoneda('USD'); setAMargen(''); setAError('')
    setModalAdd(true)
  }

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault()
    const n = aNombre.trim()
    if (!n) return
    setAError(''); setASaving(true)
    try {
      const res = await fetch('/api/marcas-catalogo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: n,
          pais_origen: aPais.trim() || null,
          moneda: aMoneda,
          margen: aMargen !== '' ? aMargen : null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setAError(data.error ?? 'Error al guardar'); return }
      setLista(prev => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setModalAdd(false)
    } catch (err: any) {
      setAError(err?.message || 'Error de red')
    } finally { setASaving(false) }
  }

  async function handleToggle(m: Marca) {
    setLista(prev => prev.map(x => x.id === m.id ? { ...x, activo: !m.activo } : x))
    try { await toggleActivoMarca(m.id, !m.activo) }
    catch { await recargar() }
  }

  function abrirEditar(m: Marca) {
    setEditando(m); setENombre(m.nombre); setEPais(m.pais_origen ?? '')
    setEMoneda(m.moneda || 'USD'); setEMargen(m.margen != null ? String(m.margen) : ''); setEError('')
  }

  async function handleGuardarEdicion(e: React.FormEvent) {
    e.preventDefault()
    if (!editando || !eNombre.trim()) return
    setEError(''); setESaving(true)
    try {
      await actualizarMarca(editando.id, eNombre, ePais, eMoneda, eMargen ? parseFloat(eMargen) : null)
      setLista(prev => prev.map(x => x.id === editando.id
        ? { ...x, nombre: eNombre.toUpperCase(), pais_origen: ePais, moneda: eMoneda, margen: eMargen ? parseFloat(eMargen) : null }
        : x
      ))
      setEditando(null)
    } catch (err: any) {
      setEError(err?.message || 'Error al guardar')
    } finally { setESaving(false) }
  }

  const filtradas = lista.filter(m => {
    const matchTexto  = m.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
                        (m.pais_origen ?? '').toLowerCase().includes(busqueda.toLowerCase())
    const matchMoneda = filtroMoneda === 'Todos' || m.moneda === filtroMoneda
    return matchTexto && matchMoneda
  })

  return (
    <div className="space-y-4">

      {/* Modal agregar */}
      {modalAdd && (
        <ModalShell titulo="Nueva marca" onClose={() => setModalAdd(false)}>
          <form onSubmit={handleAgregar} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Nombre *</label>
              <input autoFocus value={aNombre} onChange={e => setANombre(e.target.value.toUpperCase())} required
                placeholder="Nombre de la marca"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-semibold tracking-wide focus:outline-none focus:border-amber-500" />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">País de origen</label>
              <input value={aPais} onChange={e => setAPais(e.target.value)}
                placeholder="Ej: España"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Moneda</label>
                <select value={aMoneda} onChange={e => setAMoneda(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
                  {MONEDAS_MARCA.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Margen</label>
                <input type="number" min="0" step="0.0001"
                  value={aMargen} onChange={e => setAMargen(e.target.value)}
                  placeholder="Ej: 1.35"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {aError && <p className="text-red-400 text-sm">⚠ {aError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={aSaving || !aNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {aSaving ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setModalAdd(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal editar */}
      {editando && (
        <ModalShell titulo="Editar marca" onClose={() => setEditando(null)}>
          <form onSubmit={handleGuardarEdicion} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Nombre *</label>
              <input value={eNombre} onChange={e => setENombre(e.target.value.toUpperCase())} required
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-semibold tracking-wide focus:outline-none focus:border-amber-500" />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">País de origen</label>
              <input value={ePais} onChange={e => setEPais(e.target.value)} placeholder="Ej: España"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Moneda</label>
                <select value={eMoneda} onChange={e => setEMoneda(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
                  {MONEDAS_MARCA.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Margen</label>
                <input type="number" min="0" step="0.0001"
                  value={eMargen} onChange={e => setEMargen(e.target.value)}
                  placeholder="Ej: 1.35"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {eError && <p className="text-red-400 text-sm">⚠ {eError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={eSaving || !eNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {eSaving ? 'Guardando…' : 'Guardar cambios'}
              </button>
              <button type="button" onClick={() => setEditando(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Header con buscador + filtro + botón */}
      <div className="flex items-center gap-3">
        <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por marca o país…"
          className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500" />
        <select value={filtroMoneda} onChange={e => setFiltroMoneda(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
          <option value="Todos">Todas las monedas</option>
          {MONEDAS_MARCA.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <button onClick={abrirAgregar}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors whitespace-nowrap">
          + Agregar marca
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
              <th className="text-left px-5 py-3">Marca</th>
              <th className="text-left px-5 py-3">País de origen</th>
              <th className="text-center px-5 py-3">Moneda</th>
              <th className="text-center px-5 py-3">Factor Margen</th>
              <th className="text-center px-5 py-3">Estado</th>
              <th className="text-center px-5 py-3">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {filtradas.map(m => (
              <tr key={m.id} className="hover:bg-zinc-900/40 transition-colors group">
                <td className="px-5 py-3 text-white font-semibold tracking-wide">{m.nombre}</td>
                <td className="px-5 py-3 text-zinc-400">{m.pais_origen || <span className="text-zinc-700">—</span>}</td>
                <td className="px-5 py-3 text-center">
                  <span className="text-xs font-mono font-bold text-amber-400 bg-zinc-800 border border-zinc-700 px-2 py-0.5 rounded">
                    {m.moneda || 'USD'}
                  </span>
                </td>
                <td className="px-5 py-3 text-center">
                  {m.margen != null
                    ? <span className="text-xs font-mono font-bold text-emerald-400">{m.margen}</span>
                    : <span className="text-zinc-700 text-xs">—</span>
                  }
                </td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => handleToggle(m)}
                    className={`text-xs px-3 py-1 rounded-full transition-all cursor-pointer ${
                      m.activo
                        ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                        : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                    }`}>
                    {m.activo ? 'Activo' : 'Inactivo'}
                  </button>
                </td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => abrirEditar(m)}
                    className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                    ✏️ Editar
                  </button>
                </td>
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-zinc-600">Sin marcas registradas</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Tab Origen de Lead ────────────────────────────────────────────────────────
type OrigenLead = { id: string; canal: string; subcanal: string; activo: boolean }

// Canales predefinidos como punto de partida — el usuario puede agregar más
const CANALES_DEFAULT = [
  'Canales Digitales-Online',
  'Canales Presenciales y Offline',
  'Canales Relacionales y Directos',
  'Otros-Comerciales',
]

function TabOrigenesLead({ init }: { init: OrigenLead[] }) {
  const [lista,    setLista]    = useState<OrigenLead[]>(init)
  const [busqueda, setBusqueda] = useState('')

  // ── Modal agregar ──
  const [modalAdd,   setModalAdd]   = useState(false)
  const [aCanalSel,  setACanalSel]  = useState('') // canal seleccionado del dropdown
  const [aCanalNuevo,setACanalNuevo]= useState('') // canal nuevo si elige "Nuevo canal"
  const [aSubcanal,  setASubcanal]  = useState('')
  const [aError,     setAError]     = useState('')
  const [aSaving,    setASaving]    = useState(false)

  // ── Modal editar ──
  const [editando,   setEditando]   = useState<OrigenLead | null>(null)
  const [eCanal,     setECanal]     = useState('')
  const [eSubcanal,  setESubcanal]  = useState('')
  const [eError,     setEError]     = useState('')
  const [eSaving,    setESaving]    = useState(false)

  // Canales únicos que ya existen en la lista
  const canalesExistentes = [...new Set([
    ...CANALES_DEFAULT,
    ...lista.map(o => o.canal),
  ])].sort()

  async function recargar() {
    try {
      const res  = await fetch('/api/origenes-lead', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setLista(data)
    } catch { /* silencioso */ }
  }

  function abrirAgregar() {
    setACanalSel(canalesExistentes[0] ?? '')
    setACanalNuevo('')
    setASubcanal('')
    setAError('')
    setModalAdd(true)
  }

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault()
    const canal    = (aCanalSel === '__nuevo' ? aCanalNuevo : aCanalSel).trim()
    const subcanal = aSubcanal.trim()
    if (!canal)    { setAError('Debes indicar el canal');    return }
    if (!subcanal) { setAError('Debes indicar el subcanal'); return }
    setAError(''); setASaving(true)
    try {
      const res  = await fetch('/api/origenes-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canal, subcanal }),
      })
      const data = await res.json()
      if (!res.ok) { setAError(data.error ?? 'Error al guardar'); return }
      setLista(prev => [...prev, data].sort((a, b) =>
        a.canal.localeCompare(b.canal) || a.subcanal.localeCompare(b.subcanal)
      ))
      setModalAdd(false)
    } catch (err: any) {
      setAError(err?.message || 'Error de red')
    } finally { setASaving(false) }
  }

  async function handleToggle(o: OrigenLead) {
    setLista(prev => prev.map(x => x.id === o.id ? { ...x, activo: !o.activo } : x))
    try {
      const res = await fetch('/api/origenes-lead', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: o.id, activo: !o.activo }),
      })
      if (!res.ok) await recargar()
    } catch { await recargar() }
  }

  function abrirEditar(o: OrigenLead) {
    setEditando(o)
    setECanal(o.canal)
    setESubcanal(o.subcanal)
    setEError('')
  }

  async function handleGuardarEdicion(e: React.FormEvent) {
    e.preventDefault()
    if (!editando) return
    const canal    = eCanal.trim()
    const subcanal = eSubcanal.trim()
    if (!canal)    { setEError('Canal no puede estar vacío');    return }
    if (!subcanal) { setEError('Subcanal no puede estar vacío'); return }
    setEError(''); setESaving(true)
    try {
      const res  = await fetch('/api/origenes-lead', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editando.id, canal, subcanal }),
      })
      const data = await res.json()
      if (!res.ok) { setEError(data.error ?? 'Error al guardar'); return }
      setLista(prev => prev.map(x => x.id === editando.id ? data : x).sort((a, b) =>
        a.canal.localeCompare(b.canal) || a.subcanal.localeCompare(b.subcanal)
      ))
      setEditando(null)
    } catch (err: any) {
      setEError(err?.message || 'Error de red')
    } finally { setESaving(false) }
  }

  // Filtrado
  const filtradas = lista.filter(o => {
    if (!busqueda) return true
    const q = busqueda.toLowerCase()
    return o.canal.toLowerCase().includes(q) || o.subcanal.toLowerCase().includes(q)
  })

  // Agrupación por canal para visualización
  const grupos: { canal: string; items: OrigenLead[] }[] = []
  filtradas.forEach(o => {
    const g = grupos.find(g => g.canal === o.canal)
    if (g) g.items.push(o)
    else grupos.push({ canal: o.canal, items: [o] })
  })

  return (
    <div className="space-y-4">

      {/* Modal agregar */}
      {modalAdd && (
        <ModalShell titulo="Nuevo origen de lead" onClose={() => setModalAdd(false)}>
          <form onSubmit={handleAgregar} className="space-y-4">

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Canal de Origen *</label>
              <select
                value={aCanalSel}
                onChange={e => setACanalSel(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500">
                {canalesExistentes.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
                <option value="__nuevo">➕ Nuevo canal…</option>
              </select>
            </div>

            {aCanalSel === '__nuevo' && (
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Nombre del nuevo canal *</label>
                <input
                  autoFocus
                  value={aCanalNuevo}
                  onChange={e => setACanalNuevo(e.target.value)}
                  placeholder="Ej: Canales Digitales-Online"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
              </div>
            )}

            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Subcanal / Descripción *</label>
              <input
                value={aSubcanal}
                onChange={e => setASubcanal(e.target.value)}
                placeholder="Ej: WhatsApp"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>

            {aError && <p className="text-red-400 text-sm">⚠ {aError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={aSaving}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {aSaving ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setModalAdd(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal editar */}
      {editando && (
        <ModalShell titulo="Editar origen de lead" onClose={() => setEditando(null)}>
          <form onSubmit={handleGuardarEdicion} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Canal de Origen *</label>
              <input
                value={eCanal}
                onChange={e => setECanal(e.target.value)}
                list="canales-list"
                placeholder="Canal de origen"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
              <datalist id="canales-list">
                {canalesExistentes.map(c => <option key={c} value={c} />)}
              </datalist>
              <p className="text-zinc-600 text-[10px] mt-1">Puedes escribir uno nuevo o seleccionar uno existente</p>
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Subcanal / Descripción *</label>
              <input
                value={eSubcanal}
                onChange={e => setESubcanal(e.target.value)}
                placeholder="Descripción del subcanal"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>
            {eError && <p className="text-red-400 text-sm">⚠ {eError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={eSaving}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {eSaving ? 'Guardando…' : 'Guardar cambios'}
              </button>
              <button type="button" onClick={() => setEditando(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Barra de herramientas */}
      <div className="flex items-center gap-3">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar canal o subcanal…"
          className="flex-1 max-w-xs bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
        <span className="text-zinc-600 text-xs">{filtradas.length} registros</span>
        <button onClick={abrirAgregar}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors whitespace-nowrap">
          + Agregar origen
        </button>
      </div>

      {/* Tabla agrupada por canal */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
              <th className="text-left px-5 py-3">Canal de Origen</th>
              <th className="text-left px-5 py-3">Subcanal / Descripción</th>
              <th className="text-center px-5 py-3">Estado</th>
              <th className="text-center px-5 py-3">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {grupos.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-zinc-600">
                  {busqueda ? 'Sin resultados para la búsqueda' : 'Sin orígenes registrados'}
                </td>
              </tr>
            )}
            {grupos.map(grupo => (
              grupo.items.map((o, idx) => (
                <tr key={o.id} className="hover:bg-zinc-900/40 transition-colors group">
                  {/* Canal — solo se muestra en la primera fila del grupo */}
                  <td className="px-5 py-3 align-top">
                    {idx === 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-300 whitespace-nowrap">
                        {grupo.canal}
                      </span>
                    ) : (
                      <span className="block w-px h-4 bg-zinc-800 mx-5" />
                    )}
                  </td>

                  {/* Subcanal */}
                  <td className="px-5 py-3 text-zinc-300">{o.subcanal}</td>

                  {/* Activo toggle */}
                  <td className="px-5 py-3 text-center">
                    <button onClick={() => handleToggle(o)}
                      className={`text-xs px-3 py-1 rounded-full transition-all cursor-pointer ${
                        o.activo
                          ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                          : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                      }`}>
                      {o.activo ? 'Activo' : 'Inactivo'}
                    </button>
                  </td>

                  {/* Editar */}
                  <td className="px-5 py-3 text-center">
                    <button onClick={() => abrirEditar(o)}
                      className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                      ✏️ Editar
                    </button>
                  </td>
                </tr>
              ))
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Tab Tipo de Cliente ───────────────────────────────────────────────────────
type TipoCliente = { id: string; nombre: string; activo: boolean }

function TabTiposCliente({ init }: { init: TipoCliente[] }) {
  const [lista,   setLista]   = useState<TipoCliente[]>(init)

  // Modal agregar
  const [modalAdd, setModalAdd] = useState(false)
  const [aNombre,  setANombre]  = useState('')
  const [aError,   setAError]   = useState('')
  const [aSaving,  setASaving]  = useState(false)

  // Modal editar
  const [editando, setEditando] = useState<TipoCliente | null>(null)
  const [eNombre,  setENombre]  = useState('')
  const [eError,   setEError]   = useState('')
  const [eSaving,  setESaving]  = useState(false)

  async function recargar() {
    try {
      const res  = await fetch('/api/tipos-cliente', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setLista(data)
    } catch { /* silencioso */ }
  }

  function abrirAgregar() {
    setANombre(''); setAError(''); setModalAdd(true)
  }

  async function handleAgregar(e: React.FormEvent) {
    e.preventDefault()
    const nombre = aNombre.trim()
    if (!nombre) { setAError('El nombre es requerido'); return }
    setAError(''); setASaving(true)
    try {
      const res  = await fetch('/api/tipos-cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      })
      const data = await res.json()
      if (!res.ok) { setAError(data.error ?? 'Error al guardar'); return }
      setLista(prev => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setModalAdd(false)
    } catch (err: any) {
      setAError(err?.message || 'Error de red')
    } finally { setASaving(false) }
  }

  async function handleToggle(t: TipoCliente) {
    setLista(prev => prev.map(x => x.id === t.id ? { ...x, activo: !t.activo } : x))
    try {
      const res = await fetch('/api/tipos-cliente', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: t.id, activo: !t.activo }),
      })
      if (!res.ok) await recargar()
    } catch { await recargar() }
  }

  function abrirEditar(t: TipoCliente) {
    setEditando(t); setENombre(t.nombre); setEError('')
  }

  async function handleGuardarEdicion(e: React.FormEvent) {
    e.preventDefault()
    if (!editando) return
    const nombre = eNombre.trim()
    if (!nombre) { setEError('El nombre no puede estar vacío'); return }
    setEError(''); setESaving(true)
    try {
      const res  = await fetch('/api/tipos-cliente', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editando.id, nombre }),
      })
      const data = await res.json()
      if (!res.ok) { setEError(data.error ?? 'Error al guardar'); return }
      setLista(prev => prev.map(x => x.id === editando.id ? data : x)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setEditando(null)
    } catch (err: any) {
      setEError(err?.message || 'Error de red')
    } finally { setESaving(false) }
  }

  return (
    <div className="space-y-4">

      {/* Modal agregar */}
      {modalAdd && (
        <ModalShell titulo="Nuevo tipo de cliente" onClose={() => setModalAdd(false)}>
          <form onSubmit={handleAgregar} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Tipo de Cliente *</label>
              <input
                autoFocus
                value={aNombre}
                onChange={e => setANombre(e.target.value)}
                placeholder="Ej: Diseñadores"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
            </div>
            {aError && <p className="text-red-400 text-sm">⚠ {aError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={aSaving || !aNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {aSaving ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" onClick={() => setModalAdd(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal editar */}
      {editando && (
        <ModalShell titulo="Editar tipo de cliente" onClose={() => setEditando(null)}>
          <form onSubmit={handleGuardarEdicion} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Tipo de Cliente *</label>
              <input
                autoFocus
                value={eNombre}
                onChange={e => setENombre(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
            </div>
            {eError && <p className="text-red-400 text-sm">⚠ {eError}</p>}
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={eSaving || !eNombre.trim()}
                className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                {eSaving ? 'Guardando…' : 'Guardar cambios'}
              </button>
              <button type="button" onClick={() => setEditando(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Barra herramientas */}
      <div className="flex items-center justify-between">
        <span className="text-zinc-500 text-sm">{lista.length} tipo{lista.length !== 1 ? 's' : ''} registrado{lista.length !== 1 ? 's' : ''}</span>
        <button onClick={abrirAgregar}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors">
          + Agregar tipo
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
              <th className="text-left px-5 py-3">Tipo de Cliente</th>
              <th className="text-center px-5 py-3">Estado</th>
              <th className="text-center px-5 py-3">Editar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {lista.length === 0 && (
              <tr>
                <td colSpan={3} className="px-5 py-10 text-center text-zinc-600">
                  Sin tipos de cliente registrados
                </td>
              </tr>
            )}
            {lista.map(t => (
              <tr key={t.id} className="hover:bg-zinc-900/40 transition-colors group">
                <td className="px-5 py-3 text-white font-medium">{t.nombre}</td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => handleToggle(t)}
                    className={`text-xs px-3 py-1 rounded-full transition-all cursor-pointer ${
                      t.activo
                        ? 'bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400'
                        : 'bg-zinc-800 text-zinc-500 hover:bg-green-500/15 hover:text-green-400'
                    }`}>
                    {t.activo ? 'Activo' : 'Inactivo'}
                  </button>
                </td>
                <td className="px-5 py-3 text-center">
                  <button onClick={() => abrirEditar(t)}
                    className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                    ✏️ Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
const TABS = ['Comerciales', 'Ciudades', 'Marcas', 'Origen Lead', 'Tipo Cliente'] as const
type Tab = typeof TABS[number]

export default function CatalogosCliente({
  comerciales, ciudades, marcas, origenesLead, tiposCliente,
}: {
  comerciales: Comercial[]
  ciudades: Ciudad[]
  marcas: Marca[]
  origenesLead: OrigenLead[]
  tiposCliente: TipoCliente[]
}) {
  const [tab, setTab] = useState<Tab>('Comerciales')

  const TAB_ICON: Record<Tab, string> = {
    'Comerciales':  '👤',
    'Ciudades':     '🏙️',
    'Marcas':       '🏷️',
    'Origen Lead':  '📡',
    'Tipo Cliente': '🏢',
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Catálogos</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Gestión de listas del sistema</p>
      </div>

      <div className="flex gap-1 bg-zinc-900/60 p-1 rounded-xl w-fit border border-zinc-800">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
            }`}>
            {TAB_ICON[t]} {t}
          </button>
        ))}
      </div>

      {tab === 'Comerciales'  && <TabComerciales   init={comerciales}  />}
      {tab === 'Ciudades'     && <TabCiudades       init={ciudades}     />}
      {tab === 'Marcas'       && <TabMarcas         init={marcas}       />}
      {tab === 'Origen Lead'  && <TabOrigenesLead   init={origenesLead} />}
      {tab === 'Tipo Cliente' && <TabTiposCliente   init={tiposCliente} />}
    </div>
  )
}
