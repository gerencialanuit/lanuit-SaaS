import { supabase } from '@/lib/supabase'
import ClasificacionABCTabla from '@/components/ClasificacionABCTabla'

export const revalidate = 3600   // recalcular cada hora

export type ProductoABC = {
  referencia:   string
  descripcion:  string | null
  marca:        string | null
  linea:        string | null
  moneda:       string | null
  stock:        number
  costo:        number           // costo_promedio_cop o costo_unitario
  precio_venta: number | null
  valor:        number           // stock × costo
  rotacion:     number           // unidades salida en últimos 90 días
  margen:       number | null    // (precio - costo) / precio × 100
}

export default async function ClasificacionABCPage() {

  // ── 1. Productos activos ────────────────────────────────────
  const { data: prods } = await supabase
    .from('productos')
    .select('referencia, descripcion, marca, linea, moneda, costo_promedio_cop, costo_unitario, precio_venta')
    .eq('activo', true)

  // ── 2. Inventario actual ────────────────────────────────────
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')

  const invMap: Record<string, number> = {}
  ;(inv ?? []).forEach((r: any) => { invMap[r.referencia] = Number(r.cantidad_total) })

  // ── 3. Rotación: salidas de últimos 90 días ─────────────────
  const hace90 = new Date()
  hace90.setDate(hace90.getDate() - 90)
  const hace90Str = hace90.toISOString().split('T')[0]

  const { data: movs } = await supabase
    .from('movimientos')
    .select('referencia, cantidad')
    .eq('tipo_movimiento', 'SALIDA')
    .gte('fecha', hace90Str)

  const rotMap: Record<string, number> = {}
  ;(movs ?? []).forEach((m: any) => {
    rotMap[m.referencia] = (rotMap[m.referencia] ?? 0) + Math.abs(Number(m.cantidad))
  })

  // ── 4. Construir array de productos con métricas ────────────
  const productos: ProductoABC[] = (prods ?? []).map((p: any) => {
    const stock   = invMap[p.referencia] ?? 0
    const costo   = Number((p as any).costo_promedio_cop ?? p.costo_unitario ?? 0)
    const precio  = p.precio_venta ? Number(p.precio_venta) : null
    const valor   = stock * costo
    const rotacion = rotMap[p.referencia] ?? 0
    const margen  = precio != null && precio > 0 && costo > 0
      ? ((precio - costo) / precio) * 100
      : null

    return {
      referencia:   p.referencia,
      descripcion:  p.descripcion,
      marca:        p.marca,
      linea:        p.linea,
      moneda:       p.moneda,
      stock,
      costo,
      precio_venta: precio,
      valor,
      rotacion,
      margen,
    }
  }).filter((p: ProductoABC) => p.stock > 0 || p.rotacion > 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Clasificación ABC</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          Análisis Pareto del inventario · Período de rotación: últimos 90 días
        </p>
      </div>
      <ClasificacionABCTabla productos={productos} />
    </div>
  )
}
