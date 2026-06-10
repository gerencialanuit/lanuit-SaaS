'use server'

import { supabase } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'

export type DatosEmpresa = {
  tipo_razon_social: string
  razon_social: string
  tipo_identificacion: string
  identificacion: string
  digito_verificacion: string
  nombre_comercial: string
  mostrar_nombre_comercial: boolean
  ciudad: string
  direccion: string
  codigo_postal: string
  correo_contacto: string
  contacto: string
  pagina_web: string
  telefono1: string
  telefono2: string
  telefono3: string
  es_consorcio: boolean
  maneja_moneda_extranjera: boolean
  pais_impuestos: string
  zona_horaria: string
  rep_nombres: string
  rep_apellidos: string
  rep_tipo_identificacion: string
  rep_identificacion: string
  tiene_socios: boolean
  logo_url: string
}

export async function getDatosEmpresa(): Promise<DatosEmpresa | null> {
  const { data, error } = await supabase
    .from('empresa_config')
    .select('*')
    .eq('id', 'principal')
    .single()

  if (error || !data) return null
  return data as DatosEmpresa
}

export async function guardarDatosEmpresa(formData: FormData) {
  const datos: DatosEmpresa & { id: string } = {
    id: 'principal',
    tipo_razon_social:         formData.get('tipo_razon_social') as string ?? 'empresa',
    razon_social:              formData.get('razon_social') as string ?? '',
    tipo_identificacion:       formData.get('tipo_identificacion') as string ?? 'NIT',
    identificacion:            formData.get('identificacion') as string ?? '',
    digito_verificacion:       formData.get('digito_verificacion') as string ?? '',
    nombre_comercial:          formData.get('nombre_comercial') as string ?? '',
    mostrar_nombre_comercial:  formData.get('mostrar_nombre_comercial') === 'true',
    ciudad:                    formData.get('ciudad') as string ?? '',
    direccion:                 formData.get('direccion') as string ?? '',
    codigo_postal:             formData.get('codigo_postal') as string ?? '',
    correo_contacto:           formData.get('correo_contacto') as string ?? '',
    contacto:                  formData.get('contacto') as string ?? '',
    pagina_web:                formData.get('pagina_web') as string ?? '',
    telefono1:                 formData.get('telefono1') as string ?? '',
    telefono2:                 formData.get('telefono2') as string ?? '',
    telefono3:                 formData.get('telefono3') as string ?? '',
    es_consorcio:              formData.get('es_consorcio') === 'true',
    maneja_moneda_extranjera:  formData.get('maneja_moneda_extranjera') === 'true',
    pais_impuestos:            formData.get('pais_impuestos') as string ?? 'Colombia',
    zona_horaria:              formData.get('zona_horaria') as string ?? '(UTC-05) Bogotá',
    rep_nombres:               formData.get('rep_nombres') as string ?? '',
    rep_apellidos:             formData.get('rep_apellidos') as string ?? '',
    rep_tipo_identificacion:   formData.get('rep_tipo_identificacion') as string ?? 'CC',
    rep_identificacion:        formData.get('rep_identificacion') as string ?? '',
    tiene_socios:              formData.get('tiene_socios') === 'true',
    logo_url:                  formData.get('logo_url') as string ?? '',
  }

  const { error } = await supabase
    .from('empresa_config')
    .upsert(datos, { onConflict: 'id' })

  if (error) throw new Error(error.message)
  revalidatePath('/empresa')
}

export async function subirLogo(file: File): Promise<string> {
  const fileName = `empresa-logo-${Date.now()}.${file.name.split('.').pop()}`

  const { data, error } = await supabase.storage
    .from('empresa')
    .upload(fileName, file, { upsert: true })

  if (error) throw new Error(`Error al subir logo: ${error.message}`)

  const { data: publicUrl } = supabase.storage
    .from('empresa')
    .getPublicUrl(fileName)

  return publicUrl.publicUrl
}
