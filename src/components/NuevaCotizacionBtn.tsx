'use client'
import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { getCotizacionesPorCliente } from '@/app/actions'

type Tercero = { id: string; nombre: string }
type CotOrigen = { id: string; numero_cotizacion: string; nombre_proyecto: string; estado: string }

type Paso = 'tipo' | 'instalacion-pregunta' | 'instalacion-buscar'

const TIPO_INFO = {
  Productos:   { icon: '📦', label: 'Cotización de Productos',    desc: 'Productos, luminarias y equipos'       },
  Instalacion: { icon: '🔧', label: 'Cotización de Instalación',  desc: 'Servicio de instalación (10% aprox.)'  },
  Reparaciones:{ icon: '🛠️', label: 'Cotización de Reparaciones', desc: 'Reparación y mantenimiento de equipos' },
}

export default function NuevaCotizacionBtn({ terceros }: { terceros: Tercero[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [paso, setPaso] = useState<Paso>('tipo')

  // Búsqueda de cliente
  const [query,     setQuery]     = useState('')
  const [showList,  setShowList]  = useState(false)
  const [clienteSel,setClienteSel]= useState<Tercero | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Cotizaciones del cliente
  const [cots,       setCots]       = useState<CotOrigen[]>([])
  const [loadingCots,setLoadingCots]= useState(false)
  const [origenSel,  setOrigenSel]  = useState<CotOrigen | null>(null)

  const tercerosFiltrados = terceros.filter(t =>
    t.nombre.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 8)

  // Al seleccionar cliente cargar sus cotizaciones
  async function seleccionarCliente(t: Tercero) {
    setClienteSel(t)
    setQuery(t.nombre)
    setShowList(false)
    setOrigenSel(null)
    setCots([])
    setLoadingCots(true)
    const data = await getCotizacionesPorCliente(t.id)
    setCots(data)
    setLoadingCots(false)
  }

  function resetModal() {
    setPaso('tipo')
    setQuery('')
    setShowList(false)
    setClienteSel(null)
    setCots([])
    setOrigenSel(null)
  }

  function navegar(tipo: string, origenId?: string) {
    let url = `/ventas/cotizaciones/nueva?tipo=${tipo}`
    if (origenId) url += `&origen_id=${origenId}`
    setOpen(false)
    resetModal()
    router.push(url)
  }

  // Cerrar lista al hacer clic fuera
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (inputRef.current && !inputRef.current.closest('.cliente-combo')?.contains(e.target as Node))
        setShowList(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <>
      {/* Botón principal */}
      <button
        onClick={() => { resetModal(); setOpen(true) }}
        className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
        + Nueva cotización
      </button>

      {/* Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-lg shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-800">
              <div>
                <h2 className="text-white font-bold text-lg">Nueva cotización</h2>
                <p className="text-zinc-500 text-xs mt-0.5">
                  {paso === 'tipo'                && 'Selecciona el tipo de cotización'}
                  {paso === 'instalacion-pregunta'&& 'Cotización de Instalación'}
                  {paso === 'instalacion-buscar'  && 'Vincular cotización de productos'}
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            <div className="px-6 py-5 space-y-3">

              {/* ── PASO 1: Selección de tipo ─────────────────────────── */}
              {paso === 'tipo' && (
                <div className="space-y-3">
                  {(Object.entries(TIPO_INFO) as [string, typeof TIPO_INFO.Productos][]).map(([key, info]) => (
                    <button
                      key={key}
                      onClick={() => {
                        if (key === 'Instalacion') setPaso('instalacion-pregunta')
                        else navegar(key)
                      }}
                      className="w-full flex items-center gap-4 px-4 py-4 rounded-xl border border-zinc-700 bg-zinc-800/50 hover:border-amber-500/50 hover:bg-zinc-800 transition-all text-left group">
                      <span className="text-3xl">{info.icon}</span>
                      <div>
                        <p className="text-white font-semibold text-sm group-hover:text-amber-400 transition-colors">{info.label}</p>
                        <p className="text-zinc-500 text-xs mt-0.5">{info.desc}</p>
                      </div>
                      <span className="ml-auto text-zinc-600 group-hover:text-amber-400 transition-colors">→</span>
                    </button>
                  ))}
                </div>
              )}

              {/* ── PASO 2: Instalación — ¿tiene cotización de productos? */}
              {paso === 'instalacion-pregunta' && (
                <div className="space-y-4">
                  <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl p-4 text-center space-y-2">
                    <div className="text-3xl">🔧</div>
                    <p className="text-white font-semibold">¿Esta instalación está asociada a una cotización de productos?</p>
                    <p className="text-zinc-500 text-xs">Si existe una cotización de productos previa, los datos del cliente y proyecto se traerán automáticamente.</p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => { setPaso('instalacion-buscar'); setTimeout(() => inputRef.current?.focus(), 100) }}
                      className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors">
                      Sí, vincular cotización
                    </button>
                    <button
                      onClick={() => navegar('Instalacion')}
                      className="flex-1 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 font-medium text-sm transition-colors">
                      No, crear independiente
                    </button>
                  </div>
                  <button onClick={() => setPaso('tipo')} className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors">
                    ← Volver
                  </button>
                </div>
              )}

              {/* ── PASO 3: Buscar cliente y cotización origen ───────── */}
              {paso === 'instalacion-buscar' && (
                <div className="space-y-4">

                  {/* Buscador de cliente */}
                  <div className="relative cliente-combo">
                    <label className="text-xs text-zinc-400 mb-1.5 block font-medium">Cliente</label>
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={e => { setQuery(e.target.value); setShowList(true); setClienteSel(null); setCots([]); setOrigenSel(null) }}
                      onFocus={() => setShowList(true)}
                      placeholder="Buscar cliente..."
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
                    />
                    {showList && tercerosFiltrados.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-20 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl max-h-48 overflow-y-auto">
                        {tercerosFiltrados.map(t => (
                          <button
                            key={t.id}
                            onMouseDown={() => seleccionarCliente(t)}
                            className="w-full text-left px-3 py-2.5 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors first:rounded-t-xl last:rounded-b-xl">
                            {t.nombre}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lista de cotizaciones del cliente */}
                  {clienteSel && (
                    <div>
                      <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                        Cotizaciones de {clienteSel.nombre}
                      </label>

                      {loadingCots && (
                        <div className="py-6 text-center text-zinc-600 text-sm">Cargando cotizaciones…</div>
                      )}

                      {!loadingCots && cots.length === 0 && (
                        <div className="py-4 text-center text-zinc-600 text-sm border border-zinc-800 rounded-xl">
                          Sin cotizaciones de productos para este cliente
                        </div>
                      )}

                      {!loadingCots && cots.length > 0 && (
                        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                          {cots.map(c => (
                            <button
                              key={c.id}
                              onClick={() => setOrigenSel(origenSel?.id === c.id ? null : c)}
                              className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all
                                ${origenSel?.id === c.id
                                  ? 'border-amber-500/60 bg-amber-500/10'
                                  : 'border-zinc-700 bg-zinc-800/50 hover:border-zinc-600'}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs text-amber-400">{c.numero_cotizacion}</span>
                                <span className="text-[10px] text-zinc-500 border border-zinc-700 rounded px-1.5 py-0.5">{c.estado}</span>
                              </div>
                              <p className="text-xs text-zinc-300 mt-0.5 truncate">{c.nombre_proyecto}</p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Acción */}
                  <div className="flex gap-3 pt-1">
                    <button onClick={() => setPaso('instalacion-pregunta')} className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors">
                      ← Volver
                    </button>
                    <div className="flex-1" />
                    <button
                      onClick={() => navegar('Instalacion', origenSel?.id)}
                      disabled={!origenSel}
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold text-sm transition-colors">
                      Crear cotización de instalación →
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </>
  )
}
