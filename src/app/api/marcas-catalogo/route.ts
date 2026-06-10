import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
export const revalidate = 3600 // Cache por 1 hora

export async function GET() {
  const { data, error } = await supabase
    .from('marcas')
    .select('id, nombre, pais_origen, moneda, margen, activo')
    .order('nombre')
  if (error) return NextResponse.json([])
  return NextResponse.json(data ?? [])
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const nombre = (body.nombre ?? '').toUpperCase().trim()
    if (!nombre) return NextResponse.json({ error: 'El nombre de la marca es requerido' }, { status: 400 })
    const pais_origen = (body.pais_origen ?? '').trim() || null
    const moneda      = (body.moneda ?? 'USD').trim()
    const margen      = body.margen !== '' && body.margen != null ? parseFloat(body.margen) : null
    const { data, error } = await supabase
      .from('marcas')
      .insert({ nombre, pais_origen, moneda, margen })
      .select('id, nombre, pais_origen, moneda, margen, activo')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error interno' }, { status: 500 })
  }
}
