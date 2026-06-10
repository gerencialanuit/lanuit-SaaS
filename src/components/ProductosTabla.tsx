'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import EditProductoModal from './EditProductoModal'
import NuevoProductoModal from './NuevoProductoModal'

// Locale fijo para evitar hydration mismatch (server locale ≠ browser locale)
const fmtNum = (n: number) =>
  new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(n)

type Producto = {
  id_producto:         string
  referencia:          string
  descripcion:         string | null
  marca:               string | null
  linea:               string | null
  sublinea:            string | null
  tipo_producto:       string | null
  unidad_medida:       string | null
  pais_origen:         string | null
  lead_time_dias:      number | null
  tipo_abastecimiento: string | null
  moq:                 number | null
  costo_unitario:      number | null
  costo_promedio:      number | null
  precio_venta:        number | null
  moneda:              string | null
  stock_min:           number | null
  stock_max:           number | null
  stock_seguridad:     number | null
  permite_negativo:    boolean
  activo:              boolean
  imagen_url:              string | null
  imagen_dimensiones_url:  string | null
  peso_volumen:            string | null
  codigo_barras:           string | null
  url_proveedor:           string | null
  marca_badge?:            string | null
}

function FichaInline({ p, onEditar, onCerrar }: { p: Producto; onEditar: () => void; onCerrar: () => void }) {
  return (
    <div className="bg-zinc-950 border border-amber-500/20 rounded-xl p-5 mb-4 animate-in fade-in duration-200">
      <div className="flex items-start gap-5">
        {/* Imagen */}
        <div className="w-24 h-24 shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden flex items-center justify-center">
          {p.imagen_url
            ? <img src={p.imagen_url} alt={p.referencia} className="w-full h-full object-contain p-2" />
            : <span className="text-3xl">📦</span>
          }
        </div>

        {/* Info principal */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap mb-1">
            <Link href={`/productos/${encodeURIComponent(p.referencia)}`}
              className="font-mono text-amber-400 hover:text-amber-300 hover:underline text-lg font-bold">
              {p.referencia}
            </Link>
            {p.marca && <span className="bg-blue-500/15 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded text-xs">{p.marca}</span>}
            <span className={`px-2 py-0.5 rounded-full text-xs ${p.activo ? 'bg-green-500/15 text-green-400' : 'bg-zinc-800 text-zinc-400'}`}>
              {p.activo ? 'Activo' : 'Inactivo'}
            </span>
          </div>
          <p className="text-white text-sm mb-2">{p.descripcion ?? '—'}</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
            {[
              ['Línea',            p.linea ?? '—'],
              ['Unidad',           p.unidad_medida ?? '—'],
              ['País origen',      p.pais_origen ?? '—'],
              ['Abastecimiento',   p.tipo_abastecimiento ?? '—'],
              ['Costo unitario',   p.costo_unitario ? `$${fmtNum(Number(p.costo_unitario))} ${p.moneda ?? ''}` : '—'],
              ['Precio venta',     p.precio_venta ? `$${fmtNum(Number(p.precio_venta))} ${p.moneda ?? ''}` : '—'],
              ['Stock mín.',       p.stock_min ?? 0],
              ['Lead time',        p.lead_time_dias != null ? `${p.lead_time_dias} días` : '—'],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex gap-2">
                <span className="text-zinc-500 shrink-0">{k}:</span>
                <span className="text-zinc-300">{String(v)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Acciones */}
        <div className="flex flex-col gap-2 shrink-0">
          <button onClick={onEditar}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold transition-colors">
            ✏️ Editar
          </button>
          <Link href={`/productos/${encodeURIComponent(p.referencia)}`}
            className="px-3 py-1.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-zinc-400 hover:text-white text-xs text-center transition-colors">
            Ver ficha
          </Link>
          <button onClick={onCerrar} className="text-zinc-600 hover:text-zinc-400 text-xs text-center transition-colors">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ProductosTabla({ productos }: { productos: Producto[] }) {
  const router   = useRouter()
  const [editando,  setEditando]  = useState<Producto | null>(null)
  const [seleccionado, setSeleccionado] = useState<Producto | null>(null)
  const [creando,   setCreando]   = useState(false)
  const [busqueda,  setBusqueda]  = useState('')

  const filtrados = productos.filter(p => {
    const q = busqueda.toLowerCase()
    return (
      p.referencia.toLowerCase().includes(q) ||
      (p.descripcion ?? '').toLowerCase().includes(q) ||
      (p.marca       ?? '').toLowerCase().includes(q) ||
      (p.linea       ?? '').toLowerCase().includes(q)
    )
  })

  return (
    <>
      {/* Buscador + botón nuevo */}
      <div className="flex items-center gap-3 mb-3">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por referencia, descripción, marca o línea…"
          className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        {busqueda && (
          <button onClick={() => setBusqueda('')}
            className="text-zinc-500 hover:text-white text-xs border border-zinc-700 rounded-lg px-3 py-2 transition-colors">
            Limpiar
          </button>
        )}
        <span className="text-xs text-zinc-500 whitespace-nowrap">{filtrados.length} / {productos.length}</span>
        <button onClick={() => setCreando(true)}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors whitespace-nowrap">
          + Nuevo producto
        </button>
      </div>

      {/* Ficha inline del producto seleccionado */}
      {seleccionado && (
        <FichaInline
          p={seleccionado}
          onEditar={() => setEditando(seleccionado)}
          onCerrar={() => setSeleccionado(null)}
        />
      )}

      {/* Tabla */}
      <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-400 border-b border-zinc-800 text-xs uppercase bg-zinc-950/80">
                <th className="text-left px-4 py-3">Referencia</th>
                <th className="text-left px-4 py-3">Descripción</th>
                <th className="text-left px-4 py-3">Marca</th>
                <th className="text-left px-4 py-3">Línea</th>
                <th className="text-left px-4 py-3">Unidad</th>
                <th className="text-right px-4 py-3">Stock mín.</th>
                <th className="text-right px-4 py-3">Precio</th>
                <th className="text-center px-4 py-3">Estado</th>
                <th className="text-center px-4 py-3">Editar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtrados.map(p => {
                const isSelected = seleccionado?.id_producto === p.id_producto
                return (
                  <tr key={p.id_producto}
                    className={`transition-colors group cursor-pointer ${isSelected ? 'bg-amber-500/5 border-l-2 border-l-amber-500' : 'hover:bg-zinc-900/60'}`}
                    onClick={() => setSeleccionado(isSelected ? null : p)}>

                    <td className="px-4 py-3">
                      <span className="font-mono text-amber-400 hover:text-amber-300 font-medium text-sm">
                        {p.referencia}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-white">{p.descripcion ?? '—'}</td>
                    <td className="px-4 py-3">
                      {p.marca
                        ? <span className="bg-blue-500/15 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded text-xs font-medium">{p.marca}</span>
                        : <span className="text-zinc-500 text-xs">—</span>
                      }
                    </td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{p.linea ?? '—'}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{p.unidad_medida ?? '—'}</td>
                    <td className="px-4 py-3 text-right text-zinc-300">{p.stock_min ?? 0}</td>
                    <td className="px-4 py-3 text-right text-zinc-300 text-xs">
                      {p.precio_venta ? `$${fmtNum(Number(p.precio_venta))}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-center" onClick={e => e.stopPropagation()}>
                      <span className={`px-2 py-0.5 rounded-full text-xs ${p.activo ? 'bg-green-500/20 text-green-400' : 'bg-zinc-800 text-zinc-400'}`}>
                        {p.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => setEditando(p)}
                        className="text-zinc-500 hover:text-amber-400 transition-colors opacity-0 group-hover:opacity-100 text-xs border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1">
                        ✏️ Editar
                      </button>
                    </td>
                  </tr>
                )
              })}
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-zinc-500">
                    {busqueda ? `Sin resultados para "${busqueda}"` : 'Sin productos registrados'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal editar */}
      {editando && (
        <EditProductoModal
          producto={editando}
          onClose={() => setEditando(null)}
          onSaved={() => { router.refresh(); setSeleccionado(null) }}
        />
      )}

      {/* Modal nuevo producto */}
      {creando && (
        <NuevoProductoModal
          onClose={() => setCreando(false)}
          onSaved={() => { router.refresh(); setCreando(false) }}
        />
      )}
    </>
  )
}
