'use client'
import { useState, useEffect, useRef } from 'react'
import { actualizarProducto } from '@/app/actions'
import { supabase } from '@/lib/supabase'

type MarcaCatalogo = { nombre: string; pais_origen: string }

type Producto = {
  id_producto:        string
  referencia:         string
  descripcion:        string | null
  marca:              string | null
  linea:              string | null
  sublinea:           string | null
  tipo_producto:      string | null
  unidad_medida:      string | null
  pais_origen:        string | null
  lead_time_dias:     number | null
  tipo_abastecimiento: string | null
  moq:                number | null
  costo_unitario:     number | null
  costo_promedio:     number | null
  precio_venta:       number | null
  moneda:             string | null
  stock_min:          number | null
  stock_max:          number | null
  stock_seguridad:    number | null
  permite_negativo:   boolean
  activo:             boolean
  imagen_url:              string | null
  imagen_dimensiones_url:  string | null
  peso_volumen:            string | null
  codigo_barras:           string | null
  url_proveedor:           string | null
}

type Props = { producto: Producto; onClose: () => void; onSaved: () => void }

// ── Upload helper ─────────────────────────────────────────────────────────────
async function subirImagenProducto(
  file: File,
  referencia: string,
  tipo: 'principal' | 'dimensiones'
): Promise<string> {
  const ext  = file.name.split('.').pop()?.toLowerCase() ?? 'jpg'
  const path = `productos/${referencia}/${tipo}-${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('productos-imagenes')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw new Error(`Error al subir imagen: ${error.message}`)
  const { data } = supabase.storage.from('productos-imagenes').getPublicUrl(path)
  return data.publicUrl
}

// ── Zone de upload ────────────────────────────────────────────────────────────
function UploadZone({
  label,
  sublabel,
  currentUrl,
  uploading,
  onFile,
  onClear,
  emptyIcon,
}: {
  label:      string
  sublabel:   string
  currentUrl: string
  uploading:  boolean
  onFile:     (f: File) => void
  onClear:    () => void
  emptyIcon:  string
}) {
  const inputRef  = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [imgErr, setImgErr] = useState(false)

  // Resetear error cuando cambia la url
  useEffect(() => { setImgErr(false) }, [currentUrl])

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDrag(false)
    const file = e.dataTransfer.files[0]
    if (file && file.type.startsWith('image/')) onFile(file)
  }

  return (
    <div className="flex gap-4 items-start">
      {/* Preview */}
      <div className="w-24 h-24 shrink-0 bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden flex items-center justify-center relative group">
        {currentUrl && !imgErr ? (
          <>
            <img
              src={currentUrl}
              alt={label}
              onError={() => setImgErr(true)}
              className="w-full h-full object-contain p-2"
            />
            <button
              type="button"
              onClick={onClear}
              title="Quitar imagen"
              className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold rounded-xl">
              ✕
            </button>
          </>
        ) : (
          <span className="text-3xl select-none">{emptyIcon}</span>
        )}
        {uploading && (
          <div className="absolute inset-0 bg-black/70 flex items-center justify-center rounded-xl">
            <div className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {/* Drop zone */}
      <div className="flex-1 space-y-1">
        <label className="text-xs text-zinc-400 block font-medium">{label}</label>
        <div
          onDragOver={e => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors ${
            drag
              ? 'border-amber-500 bg-amber-500/10'
              : 'border-zinc-700 hover:border-zinc-500 bg-zinc-900/60 hover:bg-zinc-900'
          }`}>
          {uploading ? (
            <p className="text-amber-400 text-xs font-medium">Subiendo…</p>
          ) : currentUrl && !imgErr ? (
            <p className="text-zinc-400 text-xs">Haz clic o arrastra para reemplazar</p>
          ) : (
            <>
              <p className="text-zinc-300 text-xs font-medium">Haz clic o arrastra aquí</p>
              <p className="text-zinc-600 text-[11px] mt-0.5">PNG, JPG, WEBP · máx 5 MB</p>
            </>
          )}
        </div>
        <p className="text-zinc-600 text-[11px]">{sublabel}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f) }}
        />
      </div>
    </div>
  )
}

// ── Modal principal ────────────────────────────────────────────────────────────
export default function EditProductoModal({ producto, onClose, onSaved }: Props) {
  const [form, setForm] = useState({
    descripcion:         producto.descripcion         ?? '',
    marca:               producto.marca               ?? '',
    linea:               producto.linea               ?? '',
    sublinea:            producto.sublinea            ?? '',
    tipo_producto:       producto.tipo_producto       ?? 'PRODUCTO',
    unidad_medida:       producto.unidad_medida       ?? 'UND',
    pais_origen:         producto.pais_origen         ?? '',
    lead_time_dias:      String(producto.lead_time_dias  ?? ''),
    tipo_abastecimiento: producto.tipo_abastecimiento ?? 'IMPORTADO',
    moq:                 String(producto.moq              ?? ''),
    costo_unitario:      String(producto.costo_unitario   ?? ''),
    costo_promedio:      String(producto.costo_promedio   ?? ''),
    precio_venta:        String(producto.precio_venta     ?? ''),
    moneda:              producto.moneda              ?? 'COP',
    stock_min:           String(producto.stock_min        ?? ''),
    stock_max:           String(producto.stock_max        ?? ''),
    stock_seguridad:     String(producto.stock_seguridad  ?? ''),
    permite_negativo:    producto.permite_negativo,
    activo:              producto.activo,
    imagen_url:              producto.imagen_url              ?? '',
    imagen_dimensiones_url:  producto.imagen_dimensiones_url  ?? '',
    peso_volumen:            producto.peso_volumen            ?? '',
    codigo_barras:           producto.codigo_barras           ?? '',
    url_proveedor:           producto.url_proveedor           ?? '',
  })

  const [saving,         setSaving]         = useState(false)
  const [error,          setError]          = useState<string | null>(null)
  const [success,        setSuccess]        = useState(false)
  const [uploadingPrinc, setUploadingPrinc] = useState(false)
  const [uploadingDim,   setUploadingDim]   = useState(false)
  const [marcasCatalogo, setMarcasCatalogo] = useState<MarcaCatalogo[]>([])

  useEffect(() => {
    fetch('/api/marcas-catalogo')
      .then(r => r.json())
      .then((data: MarcaCatalogo[]) => setMarcasCatalogo(data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  function handleMarcaChange(nombre: string) {
    set('marca', nombre)
    const found = marcasCatalogo.find(m => m.nombre === nombre)
    if (found) set('pais_origen', found.pais_origen)
  }

  const set = (k: string, v: string | boolean) => setForm(f => ({ ...f, [k]: v }))
  const num = (v: string) => v !== '' ? Number(v) : null

  async function handleUploadPrincipal(file: File) {
    setUploadingPrinc(true)
    setError(null)
    try {
      const url = await subirImagenProducto(file, producto.referencia, 'principal')
      set('imagen_url', url)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setUploadingPrinc(false)
    }
  }

  async function handleUploadDimensiones(file: File) {
    setUploadingDim(true)
    setError(null)
    try {
      const url = await subirImagenProducto(file, producto.referencia, 'dimensiones')
      set('imagen_dimensiones_url', url)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setUploadingDim(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await actualizarProducto({
        id_producto:         producto.id_producto,
        descripcion:         form.descripcion.trim()         || null,
        marca:               form.marca.trim()               || null,
        linea:               form.linea.trim()               || null,
        sublinea:            form.sublinea.trim()            || null,
        tipo_producto:       form.tipo_producto              || 'PRODUCTO',
        unidad_medida:       form.unidad_medida              || 'UND',
        pais_origen:         form.pais_origen.trim()         || null,
        lead_time_dias:      num(form.lead_time_dias),
        tipo_abastecimiento: form.tipo_abastecimiento        || null,
        moq:                 num(form.moq),
        costo_unitario:      num(form.costo_unitario),
        costo_promedio:      num(form.costo_promedio),
        precio_venta:        num(form.precio_venta),
        moneda:              form.moneda                     || 'COP',
        stock_min:           num(form.stock_min),
        stock_max:           num(form.stock_max),
        stock_seguridad:     num(form.stock_seguridad),
        permite_negativo:    form.permite_negativo,
        activo:              form.activo,
        imagen_url:              form.imagen_url.trim()              || null,
        imagen_dimensiones_url:  form.imagen_dimensiones_url.trim()  || null,
        peso_volumen:            form.peso_volumen.trim()            || null,
        codigo_barras:           form.codigo_barras.trim()           || null,
        url_proveedor:           form.url_proveedor.trim()           || null,
      })
      setSuccess(true)
      setTimeout(() => { onSaved(); onClose() }, 800)
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl mx-4 flex flex-col max-h-[92vh]">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">Editar producto</h2>
            <p className="text-xs text-amber-400 font-mono mt-0.5">{producto.referencia}</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors text-xl p-1">✕</button>
        </div>

        {/* ── Scroll body ── */}
        <div className="overflow-y-auto flex-1 px-5 py-4 space-y-5">

          {error && (
            <div className="bg-red-500/10 border border-red-500/40 rounded-lg px-3 py-2 text-sm text-red-400">⚠️ {error}</div>
          )}
          {success && (
            <div className="bg-green-500/10 border border-green-500/40 rounded-lg px-3 py-2 text-sm text-green-400">✓ Guardado correctamente</div>
          )}

          {/* ── IMÁGENES ── */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase border-b border-zinc-800 pb-1">Imágenes</h3>
            <UploadZone
              label="Imagen del producto"
              sublabel="Foto principal del producto"
              currentUrl={form.imagen_url}
              uploading={uploadingPrinc}
              onFile={handleUploadPrincipal}
              onClear={() => set('imagen_url', '')}
              emptyIcon="📦"
            />
            <UploadZone
              label="Imagen de dimensiones"
              sublabel="Plano técnico o imagen de medidas del producto"
              currentUrl={form.imagen_dimensiones_url}
              uploading={uploadingDim}
              onFile={handleUploadDimensiones}
              onClear={() => set('imagen_dimensiones_url', '')}
              emptyIcon="📐"
            />

            {/* URL proveedor */}
            <div>
              <label className="text-xs text-zinc-400 mb-1 block font-medium">
                🔗 URL ficha técnica / proveedor
              </label>
              <input
                value={form.url_proveedor}
                onChange={e => set('url_proveedor', e.target.value)}
                placeholder="https://proveedor.com/producto/…"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500"
              />
              <p className="text-zinc-600 text-[11px] mt-1">Enlace a la información del producto en el sitio del proveedor</p>
              {form.url_proveedor && (
                <a
                  href={form.url_proveedor}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-amber-400 hover:text-amber-300 underline underline-offset-2 mt-0.5 inline-block transition-colors">
                  Abrir enlace ↗
                </a>
              )}
            </div>
          </div>

          {/* ── SECCIÓN: Identificación ── */}
          <Section title="Identificación">
            <Field label="Descripción">
              <input value={form.descripcion} onChange={e => set('descripcion', e.target.value)}
                placeholder="Nombre completo del producto"
                className={inp} />
            </Field>
            <Field label="Marca ★">
              <select
                value={form.marca}
                onChange={e => handleMarcaChange(e.target.value)}
                className={`${inp} focus:border-amber-500`}>
                <option value="">— Seleccionar marca —</option>
                {marcasCatalogo.map(m => (
                  <option key={m.nombre} value={m.nombre}>{m.nombre}</option>
                ))}
                {form.marca && !marcasCatalogo.find(m => m.nombre === form.marca) && (
                  <option value={form.marca}>{form.marca} (no en catálogo)</option>
                )}
              </select>
            </Field>
            <Field label="Línea">
              <input value={form.linea} onChange={e => set('linea', e.target.value)}
                placeholder="Ej: DOWNLIGHT" className={inp} />
            </Field>
            <Field label="Sublínea">
              <input value={form.sublinea} onChange={e => set('sublinea', e.target.value)}
                placeholder="Ej: EMPOTRADO" className={inp} />
            </Field>
            <Field label="Tipo de producto">
              <select value={form.tipo_producto} onChange={e => set('tipo_producto', e.target.value)} className={sel}>
                <option>PRODUCTO</option>
                <option>SERVICIO</option>
                <option>ACCESORIO</option>
                <option>REPUESTO</option>
              </select>
            </Field>
            <Field label="Código de barras">
              <input value={form.codigo_barras} onChange={e => set('codigo_barras', e.target.value)}
                placeholder="EAN / SKU" className={inp} />
            </Field>
          </Section>

          {/* ── SECCIÓN: Medidas y logística ── */}
          <Section title="Medidas y logística">
            <Field label="Unidad de medida">
              <select value={form.unidad_medida} onChange={e => set('unidad_medida', e.target.value)} className={sel}>
                <option>UND</option><option>ML</option><option>MT</option>
                <option>KG</option><option>CJ</option><option>RLL</option>
              </select>
            </Field>
            <Field label="Peso / Volumen">
              <input value={form.peso_volumen} onChange={e => set('peso_volumen', e.target.value)}
                placeholder="Ej: 0.5kg / 30x20x10cm" className={inp} />
            </Field>
            <Field label="País de origen">
              <input value={form.pais_origen} onChange={e => set('pais_origen', e.target.value)}
                placeholder="Se llena desde la marca" className={inp} />
            </Field>
            <Field label="Tipo abastecimiento">
              <select value={form.tipo_abastecimiento} onChange={e => set('tipo_abastecimiento', e.target.value)} className={sel}>
                <option>IMPORTADO</option><option>NACIONAL</option><option>MIXTO</option>
              </select>
            </Field>
            <Field label="Lead time (días)">
              <input type="number" min="0" value={form.lead_time_dias}
                onChange={e => set('lead_time_dias', e.target.value)} className={inp} />
            </Field>
            <Field label="MOQ">
              <input type="number" min="0" value={form.moq}
                onChange={e => set('moq', e.target.value)} placeholder="Mínimo de orden" className={inp} />
            </Field>
          </Section>

          {/* ── SECCIÓN: Precios ── */}
          <Section title="Precios">
            <Field label="Moneda">
              <select value={form.moneda} onChange={e => set('moneda', e.target.value)} className={sel}>
                <option>COP</option><option>USD</option><option>EUR</option>
              </select>
            </Field>
            <Field label="Costo unitario">
              <input type="number" min="0" step="any" value={form.costo_unitario}
                onChange={e => set('costo_unitario', e.target.value)} placeholder="0" className={inp} />
            </Field>
            <Field label="Costo promedio">
              <input type="number" min="0" step="any" value={form.costo_promedio}
                onChange={e => set('costo_promedio', e.target.value)} placeholder="0" className={inp} />
            </Field>
            <Field label="Precio de venta">
              <input type="number" min="0" step="any" value={form.precio_venta}
                onChange={e => set('precio_venta', e.target.value)} placeholder="0" className={inp} />
            </Field>
          </Section>

          {/* ── SECCIÓN: Inventario ── */}
          <Section title="Inventario">
            <Field label="Stock mínimo">
              <input type="number" min="0" value={form.stock_min}
                onChange={e => set('stock_min', e.target.value)} className={inp} />
            </Field>
            <Field label="Stock máximo">
              <input type="number" min="0" value={form.stock_max}
                onChange={e => set('stock_max', e.target.value)} className={inp} />
            </Field>
            <Field label="Stock de seguridad">
              <input type="number" min="0" value={form.stock_seguridad}
                onChange={e => set('stock_seguridad', e.target.value)} className={inp} />
            </Field>
            <Field label="Permite negativo">
              <Toggle value={form.permite_negativo} onChange={v => set('permite_negativo', v)} />
            </Field>
            <Field label="Producto activo">
              <Toggle value={form.activo} onChange={v => set('activo', v)} />
            </Field>
          </Section>

        </div>

        {/* ── Footer fijo ── */}
        <div className="flex gap-3 px-5 py-4 border-t border-zinc-800 shrink-0">
          <button type="button" onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 transition-colors">
            Cancelar
          </button>
          <button onClick={handleSubmit} disabled={saving || success || uploadingPrinc || uploadingDim}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/50 text-gray-900 transition-colors">
            {saving ? 'Guardando…' : success ? '✓ Guardado' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Sub-componentes ───────────────────────────────────────────────────────────
const inp = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-amber-500'
const sel = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-zinc-500 uppercase mb-3 border-b border-zinc-800 pb-1">{title}</h3>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block">{label}</label>
      {children}
    </div>
  )
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)}
      className={`relative w-10 h-5 rounded-full transition-colors ${value ? 'bg-amber-500' : 'bg-zinc-800'}`}>
      <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${value ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  )
}
