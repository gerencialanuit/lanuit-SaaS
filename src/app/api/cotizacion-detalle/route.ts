import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json([], { status: 400 })

  // Traer líneas de la cotización ordenadas por lineal y orden
  const { data: lineas, error } = await supabase
    .from('cotizaciones_detalle')
    .select('lineal, referencia, descripcion, marca, unidad_medida, cantidad, observaciones, orden')
    .eq('cotizacion_id', id)
    .order('lineal',  { ascending: true, nullsFirst: false })
    .order('orden',   { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Traer stock disponible de inventario_resumen para cada referencia
  const refs = [...new Set((lineas ?? []).map(l => l.referencia))]
  let stockMap: Record<string, number> = {}
  if (refs.length > 0) {
    const { data: inv } = await supabase
      .from('inventario_resumen')
      .select('referencia, cantidad_disponible')
      .in('referencia', refs)
    ;(inv ?? []).forEach(r => { stockMap[r.referencia] = r.cantidad_disponible ?? 0 })
  }

  const result = (lineas ?? []).map(l => ({
    ...l,
    stockDisponible: stockMap[l.referencia] ?? null,
  }))

  return NextResponse.json(result)
}
