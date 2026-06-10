import { supabase } from '@/lib/supabase'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? ''
  if (q.length < 2) return NextResponse.json([])

  const { data: productos, error } = await supabase
    .from('productos')
    .select('referencia, descripcion, marca, unidad_medida, lead_time_dias, costo_unitario, tipo_abastecimiento')
    .eq('activo', true)
    .or(`referencia.ilike.%${q}%,descripcion.ilike.%${q}%`)
    .order('referencia')
    .limit(12)

  if (error) return NextResponse.json([])

  // Enriquecer con stock disponible desde inventario_resumen
  const referencias = (productos ?? []).map((p: any) => p.referencia)
  const stockMap: Record<string, number> = {}

  if (referencias.length > 0) {
    const { data: inv } = await supabase
      .from('inventario_resumen')
      .select('referencia, cantidad_disponible')
      .in('referencia', referencias)
    ;(inv ?? []).forEach((row: any) => {
      stockMap[row.referencia] = Number(row.cantidad_disponible ?? 0)
    })
  }

  // Obtener moneda de la marca
  const marcas = (productos ?? []).map((p: any) => p.marca).filter(Boolean)
  const monedaMap: Record<string, string> = {}

  if (marcas.length > 0) {
    const { data: mcs } = await supabase
      .from('marcas')
      .select('nombre, moneda')
      .in('nombre', marcas)
    ;(mcs ?? []).forEach((m: any) => {
      monedaMap[m.nombre] = m.moneda ?? 'USD'
    })
  }

  const result = (productos ?? []).map((p: any) => ({
    referencia:          p.referencia,
    descripcion:         p.descripcion ?? '',
    marca:               p.marca ?? '',
    unidad_medida:       p.unidad_medida ?? 'UND',
    cantidad_disponible: stockMap[p.referencia] ?? 0,
    lead_time_dias:      p.lead_time_dias ?? 0,
    costo_unitario:      p.costo_unitario ?? null,
    tipo_abastecimiento: p.tipo_abastecimiento ?? null,
    moneda:              monedaMap[p.marca] ?? 'USD',
  }))

  return NextResponse.json(result)
}
