'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { guardarDatosEmpresa, getDatosEmpresa, subirLogo } from './actions'
import type { DatosEmpresa } from './actions'

const TIPOS_IDENTIFICACION = ['NIT', 'CC', 'CE', 'Pasaporte', 'RUT', 'Otro']
const TIPOS_IDENTIFICACION_REP = ['Cédula de ciudadanía', 'Cédula de extranjería', 'Pasaporte', 'NIT']
const PAISES = ['Colombia', 'México', 'Argentina', 'Chile', 'Perú', 'Ecuador', 'España', 'Estados Unidos', 'Otro']
const ZONAS_HORARIAS = [
  '(UTC-05) New York, Miami, La Habana, Puerto Príncipe, Panamá, Bogotá, Quito, Lima',
  '(UTC-06) México, Guatemala, Tegucigalpa',
  '(UTC-04) Caracas, Santiago, Asunción',
  '(UTC-03) Buenos Aires, Montevideo, São Paulo',
  '(UTC+00) Londres, Lisboa',
  '(UTC+01) Madrid, París, Berlín',
]

const EMPTY: DatosEmpresa = {
  tipo_razon_social: 'empresa',
  razon_social: '',
  tipo_identificacion: 'NIT',
  identificacion: '',
  digito_verificacion: '',
  nombre_comercial: '',
  mostrar_nombre_comercial: false,
  ciudad: '',
  direccion: '',
  codigo_postal: '',
  correo_contacto: '',
  contacto: '',
  pagina_web: '',
  telefono1: '',
  telefono2: '',
  telefono3: '',
  es_consorcio: false,
  maneja_moneda_extranjera: false,
  pais_impuestos: 'Colombia',
  zona_horaria: '(UTC-05) New York, Miami, La Habana, Puerto Príncipe, Panamá, Bogotá, Quito, Lima',
  rep_nombres: '',
  rep_apellidos: '',
  rep_tipo_identificacion: 'Cédula de ciudadanía',
  rep_identificacion: '',
  tiene_socios: false,
  logo_url: '',
}

// ── Componentes de campo ────────────────────────────────────────────────
function Campo({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="grid grid-cols-[220px_1fr] items-start gap-4 py-4 border-b border-zinc-800/60">
      <label className="text-sm text-zinc-400 pt-2">
        {label}{required && <span className="text-red-400 ml-1">*</span>}
      </label>
      <div>{children}</div>
    </div>
  )
}

const inputCls = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
const selectCls = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"

export default function EmpresaPage() {
  const [datos, setDatos] = useState<DatosEmpresa>(EMPTY)
  const [guardando, setGuardando] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  const [previewLogo, setPreviewLogo] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [ciudades, setCiudades] = useState<{ id: string; nombre: string }[]>([])

  useEffect(() => {
    // Cargar datos de la empresa
    getDatosEmpresa().then(d => {
      if (d) {
        setDatos(d)
        if (d.logo_url) setPreviewLogo(d.logo_url)
      }
    })

    // Cargar ciudades desde Supabase
    const loadCiudades = async () => {
      const { data } = await supabase
        .from('ciudades')
        .select('id, nombre')
        .eq('activo', true)
        .order('nombre', { ascending: true })
      if (data) setCiudades(data)
    }
    loadCiudades()
  }, [])

  const set = (campo: keyof DatosEmpresa, valor: string | boolean) =>
    setDatos(prev => ({ ...prev, [campo]: valor }))

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setSubiendoLogo(true)
    setMsg(null)
    try {
      // Preview local
      const reader = new FileReader()
      reader.onload = (event) => {
        setPreviewLogo(event.target?.result as string)
      }
      reader.readAsDataURL(file)

      // Subir a Supabase
      const url = await subirLogo(file)
      set('logo_url', url)
      setMsg({ tipo: 'ok', texto: 'Logo cargado correctamente.' })
    } catch (err: any) {
      setMsg({ tipo: 'error', texto: err.message ?? 'Error al cargar logo.' })
    } finally {
      setSubiendoLogo(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setMsg(null)
    try {
      const fd = new FormData()
      Object.entries(datos).forEach(([k, v]) => fd.set(k, String(v)))
      await guardarDatosEmpresa(fd)
      setMsg({ tipo: 'ok', texto: 'Datos guardados correctamente.' })
    } catch (err: any) {
      setMsg({ tipo: 'error', texto: err.message ?? 'Error al guardar.' })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">

      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold text-white">Datos de la Empresa</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Información legal y de contacto de la organización</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* ── Sección: Datos generales ── */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">Datos generales</h2>
          </div>
          <div className="px-6">

            <Campo label="Tipo razón social">
              <div className="flex items-center gap-6 pt-2">
                {[{ val: 'persona', lbl: 'Es persona' }, { val: 'empresa', lbl: 'Empresa' }].map(o => (
                  <label key={o.val} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="tipo_razon_social"
                      value={o.val}
                      checked={datos.tipo_razon_social === o.val}
                      onChange={() => set('tipo_razon_social', o.val)}
                      className="accent-amber-500 w-4 h-4"
                    />
                    <span className="text-sm text-zinc-300">{o.lbl}</span>
                  </label>
                ))}
              </div>
            </Campo>

            <Campo label="Razón social" required>
              <div className="space-y-1">
                <input
                  className={inputCls}
                  value={datos.razon_social}
                  onChange={e => set('razon_social', e.target.value)}
                  placeholder="Ej: ML TRADING COLOMBIA S A S"
                />
                <p className="text-xs text-zinc-500">Debe coincidir con la registrada en el RUT, para evitar rechazos en documentos electrónicos.</p>
              </div>
            </Campo>

            <Campo label="Tipo Identificación">
              <select className={selectCls} value={datos.tipo_identificacion} onChange={e => set('tipo_identificacion', e.target.value)}>
                {TIPOS_IDENTIFICACION.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Campo>

            <Campo label="Identificación">
              <div className="flex items-center gap-3">
                <input
                  className={inputCls}
                  value={datos.identificacion}
                  onChange={e => set('identificacion', e.target.value)}
                  placeholder="Número de identificación"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm text-zinc-400 whitespace-nowrap">Dígito Verificación</span>
                  <input
                    className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white text-center focus:outline-none focus:border-amber-500"
                    value={datos.digito_verificacion}
                    onChange={e => set('digito_verificacion', e.target.value)}
                    maxLength={1}
                    placeholder="0"
                  />
                </div>
              </div>
            </Campo>

            <Campo label="Nombre comercial">
              <div className="space-y-2">
                <input
                  className={inputCls}
                  value={datos.nombre_comercial}
                  onChange={e => set('nombre_comercial', e.target.value)}
                  placeholder="Nombre comercial"
                />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={datos.mostrar_nombre_comercial}
                    onChange={e => set('mostrar_nombre_comercial', e.target.checked)}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span className="text-sm text-zinc-400">Mostrar en representación gráfica de comprobantes electrónicos</span>
                </label>
              </div>
            </Campo>

            <Campo label="Ciudad">
              <select
                className={selectCls}
                value={datos.ciudad}
                onChange={e => set('ciudad', e.target.value)}
              >
                <option value="">— Selecciona una ciudad —</option>
                {ciudades.map(c => (
                  <option key={c.id} value={c.nombre}>{c.nombre}</option>
                ))}
              </select>
            </Campo>

            <Campo label="Dirección">
              <input
                className={inputCls}
                value={datos.direccion}
                onChange={e => set('direccion', e.target.value)}
                placeholder="Calle, número y complemento"
              />
            </Campo>

            <Campo label="Código postal">
              <input
                className={`${inputCls} max-w-[180px]`}
                value={datos.codigo_postal}
                onChange={e => set('codigo_postal', e.target.value)}
                placeholder="000000"
                maxLength={10}
              />
            </Campo>

            <Campo label="Correo contacto">
              <input
                type="email"
                className={inputCls}
                value={datos.correo_contacto}
                onChange={e => set('correo_contacto', e.target.value)}
                placeholder="correo@empresa.com"
              />
            </Campo>

            <Campo label="Contacto">
              <input
                className={inputCls}
                value={datos.contacto}
                onChange={e => set('contacto', e.target.value)}
                placeholder="Nombre del contacto"
              />
            </Campo>

            <Campo label="Página WEB">
              <input
                className={inputCls}
                value={datos.pagina_web}
                onChange={e => set('pagina_web', e.target.value)}
                placeholder="https://www.empresa.com"
              />
            </Campo>

            <Campo label="Teléfono">
              <div className="flex items-center gap-2">
                <input className={inputCls} value={datos.telefono1} onChange={e => set('telefono1', e.target.value)} placeholder="Teléfono 1" />
                <input className={inputCls} value={datos.telefono2} onChange={e => set('telefono2', e.target.value)} placeholder="Teléfono 2" />
                <input className={inputCls} value={datos.telefono3} onChange={e => set('telefono3', e.target.value)} placeholder="Teléfono 3" />
              </div>
            </Campo>

            <Campo label="Es consorcio o unión temporal">
              <div className="pt-2">
                <input
                  type="checkbox"
                  checked={datos.es_consorcio}
                  onChange={e => set('es_consorcio', e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </div>
            </Campo>

          </div>
        </section>

        {/* ── Sección: Moneda extranjera ── */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">Moneda extranjera</h2>
          </div>
          <div className="px-6">

            <Campo label="Maneja moneda extranjera">
              <div className="pt-2">
                <input
                  type="checkbox"
                  checked={datos.maneja_moneda_extranjera}
                  onChange={e => set('maneja_moneda_extranjera', e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </div>
            </Campo>

            <Campo label="País donde paga los impuestos">
              <select className={selectCls} value={datos.pais_impuestos} onChange={e => set('pais_impuestos', e.target.value)}>
                {PAISES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </Campo>

            <Campo label="Moneda">
              <p className="text-sm text-zinc-300 py-2">
                {datos.pais_impuestos === 'Colombia' ? 'Peso colombiano (COP)' : datos.pais_impuestos === 'México' ? 'Peso mexicano (MXN)' : datos.pais_impuestos === 'Argentina' ? 'Peso argentino (ARS)' : datos.pais_impuestos === 'Estados Unidos' ? 'Dólar (USD)' : 'Según país seleccionado'}
              </p>
            </Campo>

            <Campo label="Zona horaria">
              <select className={selectCls} value={datos.zona_horaria} onChange={e => set('zona_horaria', e.target.value)}>
                {ZONAS_HORARIAS.map(z => <option key={z} value={z}>{z}</option>)}
              </select>
            </Campo>

          </div>
        </section>

        {/* ── Sección: Datos del representante legal ── */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">Datos del representante legal</h2>
          </div>
          <div className="px-6">

            <Campo label="Nombres">
              <input
                className={inputCls}
                value={datos.rep_nombres}
                onChange={e => set('rep_nombres', e.target.value)}
                placeholder="Nombres del representante"
              />
            </Campo>

            <Campo label="Apellidos">
              <input
                className={inputCls}
                value={datos.rep_apellidos}
                onChange={e => set('rep_apellidos', e.target.value)}
                placeholder="Apellidos del representante"
              />
            </Campo>

            <Campo label="Tipo Identificación">
              <select className={selectCls} value={datos.rep_tipo_identificacion} onChange={e => set('rep_tipo_identificacion', e.target.value)}>
                {TIPOS_IDENTIFICACION_REP.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Campo>

            <Campo label="Identificación">
              <input
                className={`${inputCls} max-w-[280px]`}
                value={datos.rep_identificacion}
                onChange={e => set('rep_identificacion', e.target.value)}
                placeholder="Número de identificación"
              />
            </Campo>

            <Campo label="¿Tienes socios en la empresa?">
              <div className="flex items-center gap-6 pt-2">
                {[{ val: true, lbl: 'Sí' }, { val: false, lbl: 'No' }].map(o => (
                  <label key={String(o.val)} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={datos.tiene_socios === o.val}
                      onChange={() => set('tiene_socios', o.val)}
                      className="accent-amber-500 w-4 h-4"
                    />
                    <span className="text-sm text-zinc-300">{o.lbl}</span>
                  </label>
                ))}
              </div>
            </Campo>

          </div>
        </section>

        {/* ── Sección: Logo para tus documentos ── */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 py-3 bg-zinc-900/60 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">Logo para tus documentos</h2>
          </div>
          <div className="px-6">

            <Campo label="Imagen del logo">
              <div className="space-y-4">
                {previewLogo && (
                  <div className="flex items-center gap-4">
                    <img src={previewLogo} alt="Logo empresa" className="h-20 border border-zinc-700 rounded-lg p-2 bg-zinc-900" />
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewLogo(null)
                        set('logo_url', '')
                      }}
                      className="px-3 py-1.5 text-sm bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg transition-colors"
                    >
                      Eliminar
                    </button>
                  </div>
                )}
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoChange}
                    disabled={subiendoLogo}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className="px-4 py-8 border-2 border-dashed border-zinc-700 rounded-lg text-center hover:border-amber-500/50 transition-colors">
                    <p className="text-sm text-zinc-400">
                      {subiendoLogo ? 'Cargando...' : 'Arrastra una imagen aquí o haz clic para seleccionar'}
                    </p>
                    <p className="text-xs text-zinc-600 mt-1">PNG, JPG, GIF (máx. 5 MB)</p>
                  </div>
                </div>
              </div>
            </Campo>

          </div>
        </section>

        {/* ── Mensaje de resultado ── */}
        {msg && (
          <div className={`px-4 py-3 rounded-lg text-sm font-medium ${msg.tipo === 'ok' ? 'bg-green-500/15 border border-green-500/30 text-green-400' : 'bg-red-500/15 border border-red-500/30 text-red-400'}`}>
            {msg.tipo === 'ok' ? '✓ ' : '✗ '}{msg.texto}
          </div>
        )}

        {/* ── Botón guardar ── */}
        <div className="flex justify-end pb-8">
          <button
            type="submit"
            disabled={guardando}
            className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-semibold text-sm rounded-lg transition-colors"
          >
            {guardando ? 'Guardando...' : 'Guardar datos'}
          </button>
        </div>

      </form>
    </div>
  )
}
