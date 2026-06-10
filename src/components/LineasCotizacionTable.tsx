'use client'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { actualizarLineaCotizacion, eliminarLineaCotizacion, agregarLineaCotizacion } from '@/app/actions'
import { sumarDiasAHoy } from '@/lib/dates'

interface Linea {
  id: string; cotizacion_id: string; lineal: string | null; referencia: string
  descripcion: string | null; marca: string | null; unidad_medida: string
  cantidad: number; precio_unitario: number | null; descuento_pct: number | null
  observaciones: string | null; updated_at: string | null; created_at?: string | null; imagen_url: string | null
  zona?: string | null; valor_costo?: number | null; trm?: number | null
  factor_margen?: number | null; costo_cop?: number | null
  valor_unitario_antes_iva?: number | null; valor_subtotal?: number | null
  tipo_abastecimiento?: string | null; moneda?: string | null
  stock_disponible?: number | null; lead_time_dias?: number | null
  imagen_dimensiones_url?: string | null
  prereserva?: boolean | null
}
interface Sug {
  referencia: string; descripcion: string; marca: string; unidad_medida: string
  cantidad_disponible: number; lead_time_dias: number
  costo_unitario: number | null; tipo_abastecimiento: string | null; moneda: string
}

function fmtFecha(val: string | null) {
  if (!val) return '—'
  const d = new Date(val)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function fmtNum(n: number | null | undefined) {
  if (n == null) return '—'
  return n.toLocaleString('es-CO', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
}

function RefInput({ onSelect }: { onSelect: (s: Sug) => void }) {
  const [query, setQuery]   = useState('')
  const [sugs,  setSugs]    = useState<Sug[]>([])
  const [open,  setOpen]    = useState(false)
  const [sel,   setSel]     = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function buscar(q: string) {
    setQuery(q); setSel('')
    if (timer.current) clearTimeout(timer.current)
    if (q.length < 2) { setSugs([]); setOpen(false); return }
    timer.current = setTimeout(async () => {
      const data = await fetch(`/api/referencias?q=${encodeURIComponent(q)}`).then(r => r.json())
      setSugs(data); setOpen(data.length > 0)
    }, 250)
  }
  function elegir(s: Sug) { setQuery(s.referencia); setSel(s.referencia); setSugs([]); setOpen(false); onSelect(s) }

  return (
    <div className="relative">
      <input name="referencia" value={query} onChange={e => buscar(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Buscar referencia..." autoComplete="off" required
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
      {!sel && query.length >= 2 && sugs.length === 0 && (
        <p className="text-xs text-red-400 mt-1">No existe en Maestro. <a href="/productos" className="underline">Crear</a></p>
      )}
      {open && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl overflow-hidden">
          {sugs.map(s => (
            <button key={s.referencia} type="button" onMouseDown={() => elegir(s)}
              className="w-full text-left px-3 py-2 hover:bg-zinc-800 border-b border-zinc-700 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-amber-400 text-sm">{s.referencia}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded ${s.cantidad_disponible > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                  {s.cantidad_disponible > 0 ? `${s.cantidad_disponible}` : 'Sin stock'}
                </span>
              </div>
              <div className="text-zinc-300 text-xs">{s.descripcion}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const INP = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"

export default function LineasCotizacionTable({
  lineas: init,
  cotizacionId,
  cotCreatedAt = '',
  version = 1,
}: {
  lineas: Linea[]
  cotizacionId: string
  cotCreatedAt?: string
  version?: number
}) {
  const router = useRouter()
  const [lineas,    setLineas]    = useState<Linea[]>(init)
  const [editando,  setEditando]  = useState<Linea | null>(null)
  // TRM para nuevas líneas: promedio de las líneas existentes por moneda, o API+300 como fallback
  const [trmUsd, setTrmUsd] = useState<number>(4000)
  const [trmEur, setTrmEur] = useState<number>(4300)
  const [trmFuenteUsd, setTrmFuenteUsd] = useState<'lineas' | 'api'>('api')
  const [trmFuenteEur, setTrmFuenteEur] = useState<'lineas' | 'api'>('api')
  const [eliminando,setEliminando]= useState<Linea | null>(null)
  const [agregando, setAgregando] = useState(false)
  const [nuevaRef,  setNuevaRef]  = useState<Sug | null>(null)
  const [error,     setError]     = useState('')
  const [loading,   setLoading]   = useState(false)

  useEffect(() => { setLineas(init) }, [init])

  // TRM para nuevas líneas: usa el PROMEDIO de las líneas existentes por moneda.
  // Esto garantiza que una nueva versión use la TRM consistente con la cotización original.
  // Si no hay líneas para esa moneda, cae en API+300.
  useEffect(() => {
    const lineasUsd = init.filter(l => l.moneda === 'USD' && l.trm && l.trm > 0)
    const lineasEur = init.filter(l => l.moneda === 'EUR' && l.trm && l.trm > 0)

    const avgUsd = lineasUsd.length > 0
      ? Math.round(lineasUsd.reduce((s, l) => s + (l.trm ?? 0), 0) / lineasUsd.length)
      : null
    const avgEur = lineasEur.length > 0
      ? Math.round(lineasEur.reduce((s, l) => s + (l.trm ?? 0), 0) / lineasEur.length)
      : null

    if (avgUsd != null) { setTrmUsd(avgUsd); setTrmFuenteUsd('lineas') }
    if (avgEur != null) { setTrmEur(avgEur); setTrmFuenteEur('lineas') }

    // Para las monedas sin representación en líneas, completar con la API (rate + 300)
    if (avgUsd == null || avgEur == null) {
      fetch('/api/trm').then(r => r.json()).then(data => {
        if (avgUsd == null) {
          const usd = data?.usd?.rate
          if (usd && usd > 0) { setTrmUsd(Math.round(usd) + 300); setTrmFuenteUsd('api') }
        }
        if (avgEur == null) {
          const eur = data?.eur?.rate
          if (eur && eur > 0) { setTrmEur(Math.round(eur) + 300); setTrmFuenteEur('api') }
        }
      }).catch(() => { /* usa fallback 4000/4300 */ })
    }
  }, [init])

  const ordenadas = [...lineas].sort((a, b) => {
    if (a.lineal && b.lineal) return a.lineal.localeCompare(b.lineal)
    return a.lineal ? -1 : b.lineal ? 1 : 0
  })
  const grupos: Record<string, Linea[]> = {}
  const sinLineal: Linea[] = []
  ordenadas.forEach(l => { if (l.lineal) { if (!grupos[l.lineal]) grupos[l.lineal] = []; grupos[l.lineal].push(l) } else sinLineal.push(l) })
  const linealesOrdenados = Object.keys(grupos).sort()

  // Obtener marcas con sus factores
  const [marcasFactores, setMarcasFactores] = useState<Record<string, number>>({})
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)

    fetch('/api/marcas-catalogo', { signal: controller.signal })
      .then(r => r.json())
      .then(marcas => {
        const map: Record<string, number> = {}
        ;(marcas ?? []).forEach((m: any) => {
          if (m.margen != null) map[m.nombre] = m.margen
        })
        setMarcasFactores(map)
      })
      .catch(() => {}) // Silencioso si falla o timeout
      .finally(() => clearTimeout(timeout))
  }, [])

  async function submit(fn: (fd: FormData) => Promise<void>, fd: FormData, close: () => void) {
    setLoading(true); setError('')
    try {
      await fn(fd); close(); router.refresh()
    } catch (e: any) {
      const msg: string = e?.message ?? 'Error desconocido'
      // Si la respuesta es HTML (p.ej. 502 Bad Gateway de Supabase/Cloudflare), mostrar mensaje legible
      if (msg.trimStart().startsWith('<!') || msg.includes('<html') || msg.includes('Bad gateway')) {
        setError('Error de conexión con el servidor (502). Verifica que el proyecto de Supabase esté activo e intenta de nuevo.')
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleAgregar(fd: FormData) {
    fd.set('cotizacion_id', cotizacionId)
    await submit(agregarLineaCotizacion, fd, () => { setAgregando(false); setNuevaRef(null) })
  }
  async function handleGuardar(fd: FormData) {
    fd.set('referencia', editando!.referencia)
    await submit(actualizarLineaCotizacion, fd, () => setEditando(null))
  }
  async function handleEliminar(fd: FormData) {
    await submit(eliminarLineaCotizacion, fd, () => setEliminando(null))
  }

  const Fila = ({ l, i, lineal }: { l: Linea; i: number; lineal?: string }) => {
    // Cálculos financieros
    const trm = l.trm ?? 0
    const costoCop = (l.valor_costo ?? 0) * (trm || 1)
    const valorUnitarioAntesIva = (l.factor_margen ?? 1) * costoCop
    const valorSubtotal = valorUnitarioAntesIva * (l.cantidad || 1)

    // Stock y fecha planeada
    const stock = l.stock_disponible ?? null
    const lt = l.lead_time_dias ?? 0
    const fPlaneada = stock !== null && stock <= 0 && lt > 0 ? sumarDiasAHoy(lt) : null

    return (
      <tr className="hover:bg-zinc-900/50 transition-colors group">
        <td className="px-2 py-2 text-xs">
          {lineal && i === 0
            ? <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-semibold text-xs">{lineal}</span>
            : !lineal ? <span className="text-zinc-600">—</span> : null}
        </td>
        {/* IMAGEN */}
        <td className="px-2 py-2 text-center">
          {l.imagen_url
            ? <img src={l.imagen_url} alt={l.referencia} className="w-[150px] h-[150px] object-cover rounded-xl shadow-lg mx-auto" />
            : <div className="w-[150px] h-[150px] rounded-xl bg-zinc-800 flex items-center justify-center mx-auto"><span className="text-zinc-600 text-xs">Sin img.</span></div>}
        </td>
        {/* DIMENSIONES */}
        <td className="px-2 py-2 text-center">
          {l.imagen_dimensiones_url
            ? <img src={l.imagen_dimensiones_url} alt={`${l.referencia} — dimensiones`} className="w-[150px] h-[150px] object-cover rounded-xl shadow-lg mx-auto" />
            : <div className="w-[150px] h-[150px] rounded-xl bg-zinc-800 flex items-center justify-center mx-auto"><span className="text-zinc-600 text-xs">Sin dim.</span></div>}
        </td>
        <td className="px-2 py-2 text-center">
          <Link href={`/productos/${encodeURIComponent(l.referencia)}`} className="font-mono text-amber-400 hover:underline text-xs">{l.referencia}</Link>
        </td>
        <td className="px-2 py-2 text-zinc-300 text-xs max-w-48 truncate">{l.descripcion ?? '—'}</td>
        <td className="px-2 py-2 relative group/zona">
          <span className="block truncate max-w-[80px] text-zinc-400 text-xs cursor-default">{l.zona ?? '—'}</span>
          {l.zona && (
            <div className="pointer-events-none absolute z-50 hidden group-hover/zona:block top-0 left-full ml-2 bg-zinc-800 border border-zinc-600 rounded-lg px-3 py-2 text-xs text-white shadow-2xl min-w-[180px] max-w-[320px] whitespace-pre-wrap break-words">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 font-semibold">Zona</p>
              {l.zona}
            </div>
          )}
        </td>
        <td className="px-2 py-2 text-zinc-400 text-xs">{l.unidad_medida}</td>
        <td className="px-2 py-2 text-right text-white font-semibold text-xs">{Number(l.cantidad).toLocaleString()}</td>
        <td className="px-2 py-2 text-right text-zinc-300 text-xs">${fmtNum(l.valor_costo)}</td>
        <td className="px-2 py-2 text-right text-zinc-300 text-xs">{l.moneda ?? 'USD'}</td>
        <td className="px-2 py-2 text-right text-amber-400 font-semibold text-xs">{fmtNum(trm)}</td>
        <td className="px-2 py-2 text-right text-zinc-300 text-xs">{fmtNum(l.factor_margen)}</td>
        <td className="px-2 py-2 text-right text-zinc-300 text-xs">${fmtNum(costoCop)}</td>
        <td className="px-2 py-2 text-right text-amber-400 font-semibold text-xs">${fmtNum(valorUnitarioAntesIva)}</td>
        <td className="px-2 py-2 text-right text-amber-400 font-bold text-xs">${fmtNum(valorSubtotal)}</td>
        <td className="px-2 py-2 relative group/obs">
          <span className="block truncate max-w-[80px] text-zinc-400 text-xs cursor-default">{l.observaciones ?? '—'}</span>
          {l.observaciones && (
            <div className="pointer-events-none absolute z-50 hidden group-hover/obs:block top-0 left-full ml-2 bg-zinc-800 border border-zinc-600 rounded-lg px-3 py-2 text-xs text-white shadow-2xl min-w-[220px] max-w-[360px] whitespace-pre-wrap break-words">
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1 font-semibold">Observaciones</p>
              {l.observaciones}
            </div>
          )}
        </td>
        {/* STOCK */}
        <td className="px-2 py-2 text-center">
          {stock !== null
            ? <span className={`text-xs font-bold ${stock > 0 ? 'text-green-400' : 'text-red-400'}`}>{stock}</span>
            : <span className="text-zinc-600 text-xs">—</span>}
        </td>
        {/* F. PLANEADA */}
        <td className="px-2 py-2 text-center">
          {fPlaneada
            ? <span className="text-xs text-orange-400 font-mono whitespace-nowrap">{fPlaneada}</span>
            : stock !== null && stock <= 0
              ? <span className="text-xs text-zinc-600 italic">Sin LT</span>
              : null}
        </td>
        {/* ÚLT. ACTUALIZACIÓN */}
        {(() => {
          // Línea editada: updated_at supera created_at en más de 30s
          const fueMod = l.updated_at && l.created_at
            ? new Date(l.updated_at).getTime() - new Date(l.created_at).getTime() > 30_000
            : false

          // Línea nueva en esta versión: fue agregada después de que la cotización se creó
          // (las líneas clonadas se insertan al mismo tiempo que la cotización; margen de 2 min)
          const esNueva = version > 1 && !!l.created_at && !!cotCreatedAt
            ? new Date(l.created_at).getTime() > new Date(cotCreatedAt).getTime() + 2 * 60 * 1000
            : false

          const esRojo = fueMod || esNueva

          return (
            <td className="px-2 py-2 text-center">
              <div className="flex flex-col items-center gap-0.5">
                {esNueva && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-red-400 bg-red-500/10 border border-red-500/20 rounded px-1.5 py-0.5 leading-tight">
                    ✦ Nueva
                  </span>
                )}
                {!esNueva && fueMod && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-red-400 bg-red-500/10 border border-red-500/20 rounded px-1.5 py-0.5 leading-tight">
                    ✎ Editada
                  </span>
                )}
                <span className={`text-xs font-mono whitespace-nowrap ${esRojo ? 'text-red-400 font-semibold' : 'text-zinc-500'}`}>
                  {fmtFecha(esNueva ? (l.created_at ?? null) : l.updated_at)}
                </span>
              </div>
            </td>
          )
        })()}
        <td className="px-2 py-2">
          <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => { setEditando(l); setError('') }} className="text-zinc-500 hover:text-amber-400 px-1.5 py-0.5 rounded hover:bg-zinc-800 text-xs">✏️</button>
            <button onClick={() => { setEliminando(l); setError('') }} className="text-zinc-500 hover:text-red-400 px-1.5 py-0.5 rounded hover:bg-zinc-800 text-xs">🗑️</button>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-xs" style={{ minWidth: '1400px' }}>
          <thead>
            <tr className="text-zinc-500 uppercase border-b border-zinc-800">
              <th className="text-left px-2 py-2 w-12">Lineal</th>
              <th className="text-center px-2 py-2 w-[170px]">Img.</th>
              <th className="text-center px-2 py-2 w-[170px]">Dimensiones</th>
              <th className="text-left px-2 py-2 w-24">Ref.</th>
              <th className="text-left px-2 py-2 w-48">Desc.</th>
              <th className="text-left px-2 py-2 w-20">Zona</th>
              <th className="text-left px-2 py-2 w-14">Unid.</th>
              <th className="text-right px-2 py-2 w-16">Cant.</th>
              <th className="text-right px-2 py-2 w-20">V. Costo</th>
              <th className="text-center px-2 py-2 w-14">Mon.</th>
              <th className="text-right px-2 py-2 w-20">TRM</th>
              <th className="text-right px-2 py-2 w-20">Factor M.</th>
              <th className="text-right px-2 py-2 w-20">Costo COP</th>
              <th className="text-right px-2 py-2 w-20">V. Unit.</th>
              <th className="text-right px-2 py-2 w-20">V. Subtotal</th>
              <th className="text-left px-2 py-2 w-20">Obs.</th>
              <th className="text-center px-2 py-2 w-16">Stock</th>
              <th className="text-center px-2 py-2 w-28">F. Planeada</th>
              <th className="text-center px-2 py-2 w-36">Últ. actualización</th>
              <th className="w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {linealesOrdenados.map(lineal => grupos[lineal].map((l, i) => <Fila key={l.id} l={l} i={i} lineal={lineal} />))}
            {sinLineal.map(l => <Fila key={l.id} l={l} i={0} />)}
            {lineas.length === 0 && <tr><td colSpan={20} className="px-2 py-8 text-center text-zinc-600">Sin referencias</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="p-3 border-t border-zinc-800">
        <button onClick={() => { setAgregando(true); setError(''); setNuevaRef(null) }}
          className="flex items-center gap-2 text-sm text-zinc-400 hover:text-amber-400 hover:bg-zinc-900 px-3 py-2 rounded-lg transition-colors w-full">
          <span className="text-lg">+</span> Agregar referencia
        </button>
      </div>

      {/* Modal agregar */}
      {agregando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 sticky top-0 bg-zinc-950">
              <h2 className="text-white font-semibold">Agregar referencia</h2>
              <button onClick={() => { setAgregando(false); setNuevaRef(null) }} className="text-zinc-500 hover:text-white text-2xl">×</button>
            </div>
            <form onSubmit={e => { e.preventDefault(); handleAgregar(new FormData(e.currentTarget)) }} className="p-5 space-y-4">
              <input type="hidden" name="cotizacion_id" value={cotizacionId} />
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Referencia <span className="text-red-400">*</span></label>
                <RefInput onSelect={s => setNuevaRef(s)} />
              </div>
              {nuevaRef && (
                <div className="bg-zinc-900 rounded-lg px-3 py-2 text-xs space-y-0.5">
                  <p className="text-zinc-400">Descripción: <span className="text-white">{nuevaRef.descripcion || '—'}</span></p>
                  <p className="text-zinc-400">Marca: <span className="text-white">{nuevaRef.marca || '—'}</span></p>
                  <p className="text-zinc-400">Moneda: <span className="text-white">{nuevaRef.moneda || 'USD'}</span></p>
                  <p className="text-zinc-400">Costo unitario: <span className="text-white">${fmtNum(nuevaRef.costo_unitario)}</span></p>
                  <p className="text-zinc-400">Stock disponible: <span className={nuevaRef.cantidad_disponible > 0 ? 'text-green-400' : 'text-red-400'}>{nuevaRef.cantidad_disponible}</span></p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs text-zinc-400 mb-1">Lineal</label><input name="lineal" placeholder="L1" className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">Zona</label><input name="zona" placeholder="Bogotá" className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">Cantidad *</label><input name="cantidad" type="number" min="0.01" step="any" required className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">V. Costo {nuevaRef?.moneda}</label><input key={`vc-${nuevaRef?.referencia ?? 'vacio'}`} name="valor_costo" type="number" min="0" step="any" defaultValue={nuevaRef?.costo_unitario ?? ''} className={INP} /></div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    TRM
                    {nuevaRef?.moneda === 'USD' && (
                      <span className={`ml-1.5 text-[10px] font-semibold ${trmFuenteUsd === 'lineas' ? 'text-amber-500' : 'text-zinc-500'}`}>
                        {trmFuenteUsd === 'lineas' ? `↳ Prom. versión: ${trmUsd.toLocaleString('es-CO')}` : '(TRM+300)'}
                      </span>
                    )}
                    {nuevaRef?.moneda === 'EUR' && (
                      <span className={`ml-1.5 text-[10px] font-semibold ${trmFuenteEur === 'lineas' ? 'text-amber-500' : 'text-zinc-500'}`}>
                        {trmFuenteEur === 'lineas' ? `↳ Prom. versión: ${trmEur.toLocaleString('es-CO')}` : '(TRM+300)'}
                      </span>
                    )}
                  </label>
                  <input
                    key={`trm-${nuevaRef?.referencia ?? 'vacio'}`}
                    name="trm"
                    type="number"
                    min="0"
                    step="any"
                    defaultValue={
                      nuevaRef?.moneda === 'USD' ? trmUsd
                      : nuevaRef?.moneda === 'EUR' ? trmEur
                      : ''
                    }
                    className={INP}
                  />
                </div>
                <div><label className="block text-xs text-zinc-400 mb-1">Factor Margen</label><input key={`fm-${nuevaRef?.referencia ?? 'vacio'}`} name="factor_margen" type="number" min="0" step="0.0001" defaultValue={nuevaRef?.marca && marcasFactores[nuevaRef.marca] ? marcasFactores[nuevaRef.marca] : ''} className={INP} /></div>
              </div>
              <div><label className="block text-xs text-zinc-400 mb-1">Observaciones</label><textarea name="observaciones" rows={2} className={`${INP} resize-none`} /></div>
              {/* Flag Pre-reserva */}
              <div className="flex items-center gap-3 bg-amber-500/5 border border-amber-500/20 rounded-lg px-4 py-3">
                <input type="checkbox" id="prereserva_add" name="prereserva" className="w-4 h-4 accent-amber-500 cursor-pointer" />
                <label htmlFor="prereserva_add" className="cursor-pointer select-none">
                  <p className="text-sm text-white font-medium">🔒 Pre-reserva</p>
                  <p className="text-xs text-zinc-500">Bloquea inventario al guardar la cotización</p>
                </label>
              </div>
              <input type="hidden" name="marca" value={nuevaRef?.marca ?? ''} />
              <input type="hidden" name="tipo_abastecimiento" value={nuevaRef?.tipo_abastecimiento ?? ''} />
              <input type="hidden" name="moneda" value={nuevaRef?.moneda ?? 'USD'} />
              {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => { setAgregando(false); setNuevaRef(null) }} className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">Cancelar</button>
                <button type="submit" disabled={loading || !nuevaRef} className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-40">{loading ? 'Guardando...' : 'Agregar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal editar */}
      {editando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 sticky top-0 bg-zinc-950">
              <div><h2 className="text-white font-semibold">Editar línea</h2><p className="text-amber-400 font-mono text-sm">{editando.referencia}</p></div>
              <button onClick={() => setEditando(null)} className="text-zinc-500 hover:text-white text-2xl">×</button>
            </div>
            <form onSubmit={e => { e.preventDefault(); handleGuardar(new FormData(e.currentTarget)) }} className="p-5 space-y-4">
              <input type="hidden" name="id" value={editando.id} />
              <input type="hidden" name="cotizacion_id" value={editando.cotizacion_id} />
              <input type="hidden" name="referencia" value={editando.referencia} />
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs text-zinc-400 mb-1">Lineal</label><input name="lineal" defaultValue={editando.lineal ?? ''} placeholder="L1" className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">Zona</label><input name="zona" defaultValue={editando.zona ?? ''} placeholder="Bogotá" className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">Cantidad *</label><input name="cantidad" type="number" min="0.01" step="any" defaultValue={editando.cantidad} required className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">V. Costo ({editando.moneda})</label><input name="valor_costo" type="number" min="0" step="any" defaultValue={editando.valor_costo ?? ''} className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">TRM</label><input name="trm" type="number" min="0" step="any" defaultValue={editando.trm ?? ''} className={INP} /></div>
                <div><label className="block text-xs text-zinc-400 mb-1">Factor Margen</label><input name="factor_margen" type="number" min="0" step="0.0001" defaultValue={editando.factor_margen ?? ''} className={INP} /></div>
              </div>
              <div><label className="block text-xs text-zinc-400 mb-1">Observaciones</label><textarea name="observaciones" defaultValue={editando.observaciones ?? ''} rows={3} className={`${INP} resize-none`} /></div>
              {/* Flag Pre-reserva */}
              <div className="flex items-center gap-3 bg-amber-500/5 border border-amber-500/20 rounded-lg px-4 py-3">
                <input
                  type="checkbox"
                  id="prereserva_check"
                  name="prereserva"
                  defaultChecked={editando.prereserva ?? false}
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
                <label htmlFor="prereserva_check" className="cursor-pointer select-none">
                  <p className="text-sm text-white font-medium">🔒 Pre-reserva</p>
                  <p className="text-xs text-zinc-500">Bloquea inventario al guardar la cotización</p>
                </label>
              </div>
              {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={() => setEditando(null)} className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">Cancelar</button>
                <button type="submit" disabled={loading} className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50">{loading ? 'Guardando...' : 'Guardar cambios'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal eliminar */}
      {eliminando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-sm shadow-2xl p-6 text-center space-y-4">
            <h2 className="text-white font-semibold">¿Eliminar esta línea?</h2>
            <p className="text-amber-400 text-sm font-mono">{eliminando.referencia}</p>
            <p className="text-zinc-500 text-xs">Esta acción no se puede deshacer.</p>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3">
              <button onClick={() => { setEliminando(null); setError('') }} className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">Cancelar</button>
              <form onSubmit={e => { e.preventDefault(); handleEliminar(new FormData(e.currentTarget)) }} className="flex-1">
                <input type="hidden" name="id" value={eliminando.id} />
                <input type="hidden" name="cotizacion_id" value={eliminando.cotizacion_id} />
                <button type="submit" disabled={loading} className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50">{loading ? 'Eliminando...' : 'Sí, eliminar'}</button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
