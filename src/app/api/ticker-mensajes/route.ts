import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const revalidate = 0

export async function GET() {
  const { data, error } = await supabase
    .from('ticker_mensajes')
    .select('id, mensaje, orden')
    .eq('activo', true)
    .order('orden', { ascending: true })

  if (error) return NextResponse.json([], { status: 500 })
  return NextResponse.json(data ?? [])
}
