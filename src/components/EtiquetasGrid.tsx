'use client'
import { useState, useMemo } from 'react'
import type { ProductoEtiqueta } from '@/app/inventario/etiquetas/page'

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

function QRCode({ data, size = 80 }: { data: string; size?: number }) {
  const url = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}&bgcolor=ffffff&color=000000&margin=4`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`QR ${data}`}
      width={size}
      height={size}
      className="block"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

type Seleccion = Record<string, number>  // referencia → copias

function EtiquetaPreview({ producto, copias }: { producto: ProductoEtiqueta; copias: number }) {
  return (
    <div
      className="etiqueta-imprimible bg-white text-black rounded border border-zinc-300"
      style={{ width: '5.4cm', minHeight: '3.8cm', padding: '4px', fontFamily: 'monospace' }}
    >
      <div className="flex gap-1">
        <QRCode data={producto.referencia} size={72} />
        <div className="flex-1 min-w-0 ml-1">
          <p className="font-bold text-[8pt] leading-tight truncate">{producto.referencia}</p>
          {producto.marca && (
            <p className="text-[6.5pt] text-zinc-500 leading-tight">{producto.marca}</p>
          )}
          <p className="text-[6.5pt] leading-tight mt-0.5 line-clamp-2"
            style={{ maxHeight: '1.8em', overflow: 'hidden' }}>
            {producto.descripcion ?? ''}
          </p>
          {producto.precio_venta && producto.precio_venta > 0 && (
            <p className="font-bold text-[8pt] mt-1">{fmtCOP(producto.precio_venta)}</p>
          )}
          {producto.unidad_medida && (
            <p className="text-[6.5pt] text-zinc-500">{producto.unidad_medida}</p>
          )}
        </div>
      </div>
      {copias > 1 && (
        <p className="text-[6pt] text-zinc-400 text-right mt-0.5">× {copias} copias</p>
      )}
    </div>
  )
}

export default function EtiquetasGrid({ productos }: { productos: ProductoEtiqueta[] }) {
  const [busqueda,   setBusqueda]   = useState('')
  const [seleccion,  setSeleccion]  = useState<Seleccion>({})
  const [imprimiendo, setImprimiendo] = useState(false)

  const filtrados = useMemo(() => {
    if (!busqueda) return productos
    const q = busqueda.toLowerCase()
    return productos.filter(p =>
      p.referencia.toLowerCase().includes(q) ||
      (p.descripcion ?? '').toLowerCase().includes(q) ||
      (p.marca ?? '').toLowerCase().includes(q)
    )
  }, [productos, busqueda])

  const seleccionados = useMemo(() =>
    productos.filter(p => (seleccion[p.referencia] ?? 0) > 0),
    [productos, seleccion]
  )

  const totalEtiquetas = seleccionados.reduce((s, p) => s + (seleccion[p.referencia] ?? 0), 0)

  function toggleSeleccion(ref: string) {
    setSeleccion(prev => ({
      ...prev,
      [ref]: prev[ref] ? 0 : 1,
    }))
  }

  function setCopias(ref: string, copias: number) {
    setSeleccion(prev => ({ ...prev, [ref]: Math.max(0, copias) }))
  }

  function seleccionarTodos() {
    const nuevo: Seleccion = {}
    filtrados.forEach(p => { nuevo[p.referencia] = 1 })
    setSeleccion(nuevo)
  }

  function limpiarSeleccion() {
    setSeleccion({})
  }

  function imprimir() {
    setImprimiendo(true)
    setTimeout(() => {
      window.print()
      setImprimiendo(false)
    }, 200)
  }

  return (
    <>
      {/* Estilos de impresión */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #zona-impresion { display: flex !important; }
          #zona-impresion .etiqueta-imprimible { break-inside: avoid; }
        }
        @media screen {
          #zona-impresion { display: none; }
        }
      `}</style>

      {/* Zona de impresión (solo visible en print) */}
      <div id="zona-impresion"
        style={{
          display: 'none',
          flexWrap: 'wrap',
          gap: '4px',
          padding: '8px',
          backgroundColor: 'white',
        }}>
        {seleccionados.flatMap(p =>
          Array.from({ length: seleccion[p.referencia] ?? 1 }, (_, i) => (
            <EtiquetaPreview key={`${p.referencia}-${i}`} producto={p} copias={1} />
          ))
        )}
      </div>

      <div className="grid grid-cols-[1fr_340px] gap-6">

        {/* ── Columna izquierda: catálogo ── */}
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center">
            <input
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Filtrar productos…"
              className="flex-1 min-w-[200px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <button onClick={seleccionarTodos}
              className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white rounded-lg transition-colors">
              Seleccionar todos
            </button>
            {seleccionados.length > 0 && (
              <button onClick={limpiarSeleccion}
                className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white rounded-lg transition-colors">
                ✕ Limpiar
              </button>
            )}
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                  <th className="w-10 px-3 py-3" />
                  <th className="text-left px-4 py-3">Referencia</th>
                  <th className="text-left px-4 py-3">Descripción</th>
                  <th className="text-left px-3 py-3">Marca</th>
                  <th className="text-right px-4 py-3">Precio</th>
                  <th className="text-center px-4 py-3">Copias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {filtrados.map(p => {
                  const copias = seleccion[p.referencia] ?? 0
                  const selected = copias > 0
                  return (
                    <tr key={p.referencia}
                      className={`transition-colors cursor-pointer ${selected ? 'bg-amber-500/5' : 'hover:bg-zinc-900/40'}`}
                      onClick={() => toggleSeleccion(p.referencia)}>
                      <td className="px-3 py-2.5 text-center" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleSeleccion(p.referencia)}
                          className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold text-amber-400">{p.referencia}</td>
                      <td className="px-4 py-2.5 text-white max-w-[200px]">
                        <span className="block truncate" title={p.descripcion ?? ''}>{p.descripcion ?? '—'}</span>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-400">{p.marca ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-zinc-300">
                        {p.precio_venta && p.precio_venta > 0 ? fmtCOP(p.precio_venta) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-center" onClick={e => e.stopPropagation()}>
                        {selected ? (
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={copias}
                            onChange={e => setCopias(p.referencia, parseInt(e.target.value) || 1)}
                            className="w-14 px-2 py-0.5 text-center bg-zinc-900 border border-amber-500/50 rounded text-amber-300 font-bold text-xs focus:outline-none"
                          />
                        ) : (
                          <span className="text-zinc-700">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filtrados.length === 0 && (
              <div className="py-12 text-center">
                <p className="text-zinc-500">Sin resultados</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Columna derecha: previsualización ── */}
        <div className="space-y-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 sticky top-6">
            <h3 className="text-sm font-semibold text-white mb-1">Vista previa</h3>
            <p className="text-xs text-zinc-500 mb-4">
              {seleccionados.length === 0
                ? 'Selecciona productos de la lista'
                : `${seleccionados.length} producto${seleccionados.length !== 1 ? 's' : ''} · ${totalEtiquetas} etiqueta${totalEtiquetas !== 1 ? 's' : ''} en total`
              }
            </p>

            {seleccionados.length > 0 && (
              <>
                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1 mb-4">
                  {seleccionados.map(p => (
                    <div key={p.referencia} className="flex items-start gap-3">
                      <div className="shrink-0">
                        <EtiquetaPreview producto={p} copias={seleccion[p.referencia] ?? 1} />
                      </div>
                      <div className="flex-1 min-w-0 pt-1">
                        <p className="text-xs font-mono text-amber-400 font-bold">{p.referencia}</p>
                        <p className="text-[10px] text-zinc-400 truncate">{p.descripcion ?? ''}</p>
                        <div className="flex items-center gap-1 mt-1.5">
                          <button onClick={() => setCopias(p.referencia, Math.max(0, (seleccion[p.referencia] ?? 1) - 1))}
                            className="w-5 h-5 text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-white rounded transition-colors flex items-center justify-center">
                            −
                          </button>
                          <span className="text-xs font-bold text-amber-300 w-6 text-center tabular-nums">{seleccion[p.referencia] ?? 1}</span>
                          <button onClick={() => setCopias(p.referencia, (seleccion[p.referencia] ?? 1) + 1)}
                            className="w-5 h-5 text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-white rounded transition-colors flex items-center justify-center">
                            +
                          </button>
                          <button onClick={() => setCopias(p.referencia, 0)}
                            className="ml-1 text-zinc-600 hover:text-red-400 text-[10px] transition-colors">
                            ✕
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t border-zinc-800 pt-4">
                  <button
                    onClick={imprimir}
                    disabled={imprimiendo}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-xl transition-colors text-sm">
                    {imprimiendo ? 'Preparando…' : `🖨️ Imprimir ${totalEtiquetas} etiqueta${totalEtiquetas !== 1 ? 's' : ''}`}
                  </button>
                  <p className="text-[10px] text-zinc-600 text-center mt-2">
                    Formato: 5.4 × 3.8 cm · Genera etiquetas con código QR listo para escanear
                  </p>
                </div>
              </>
            )}

            {seleccionados.length === 0 && (
              <div className="py-8 text-center">
                <p className="text-4xl mb-3">🏷️</p>
                <p className="text-zinc-600 text-xs">Las etiquetas aparecerán aquí</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </>
  )
}
