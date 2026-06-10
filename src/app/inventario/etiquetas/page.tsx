import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import EtiquetasGrid from '@/components/EtiquetasGrid'

export const revalidate = 3600

export type ProductoEtiqueta = {
  referencia:   string
  descripcion:  string | null
  marca:        string | null
  linea:        string | null
  unidad_medida: string | null
  costo:        number
  precio_venta: number | null
  stock:        number
}

export default async function EtiquetasPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; marca?: string }>
}) {
  const sp       = await searchParams
  const filtRef  = (sp.ref   ?? '').trim().toUpperCase()
  const filtMarca = (sp.marca ?? '').trim()

  // Maestro de productos
  let q = supabase
    .from('productos')
    .select('referencia, descripcion, marca, linea, unidad_medida, costo_promedio_cop, costo_unitario, precio_venta')
    .eq('activo', true)
    .order('referencia')
    .limit(300)

  if (filtRef)   q = q.ilike('referencia',   `%${filtRef}%`)
  if (filtMarca) q = q.ilike('marca',        `%${filtMarca}%`)

  const { data: prods } = await q

  // Stock actual
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible')

  const stockMap: Record<string, number> = {}
  ;(inv ?? []).forEach((r: any) => { stockMap[r.referencia] = Number(r.cantidad_disponible ?? 0) })

  const productos: ProductoEtiqueta[] = (prods ?? []).map((p: any) => ({
    referencia:    p.referencia,
    descripcion:   p.descripcion,
    marca:         p.marca,
    linea:         p.linea,
    unidad_medida: p.unidad_medida,
    costo:         Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0),
    precio_venta:  p.precio_venta ? Number(p.precio_venta) : null,
    stock:         stockMap[p.referencia] ?? 0,
  }))

  // Marcas disponibles para filtro
  const { data: marcasRaw } = await supabase
    .from('productos')
    .select('marca')
    .eq('activo', true)
    .not('marca', 'is', null)
  const marcas = [...new Set((marcasRaw ?? []).map((p: any) => p.marca as string))].sort()

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Etiquetas e Impresión</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Genera etiquetas con código QR para imprimir — selecciona productos y cantidad de copias
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* Filtros de búsqueda */}
      <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-3 gap-3 items-end">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia</label>
            <input name="ref" defaultValue={filtRef} placeholder="Buscar referencia…"
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white font-mono uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Marca</label>
            <select name="marca" defaultValue={filtMarca}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500">
              <option value="">Todas las marcas</option>
              {marcas.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
              Buscar
            </button>
            {(filtRef || filtMarca) && (
              <Link href="/inventario/etiquetas"
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                ✕ Limpiar
              </Link>
            )}
            <span className="text-zinc-600 text-xs ml-auto">{productos.length} productos</span>
          </div>
        </div>
      </form>

      {/* Grid de etiquetas con selector de copias */}
      <EtiquetasGrid productos={productos} />

    </div>
  )
}
