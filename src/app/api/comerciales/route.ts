import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await supabase
    .from('comerciales')
    .select('id, nombre, alias, cargo, telefono, activo')
    .order('nombre')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const nombre = (body.nombre ?? '').trim()
    if (!nombre) return NextResponse.json({ error: 'El nombre es requerido' }, { status: 400 })
    const { data, error } = await supabase
      .from('comerciales')
      .insert({ nombre, alias: body.alias || null, cargo: body.cargo || null, telefono: body.telefono || null })
      .select('id, nombre, alias, cargo, telefono, activo')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'Error interno' }, { status: 500 })
  }
}
