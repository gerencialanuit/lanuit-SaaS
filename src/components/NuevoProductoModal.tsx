'use client'
import { useState, useEffect } from 'react'
import { crearProducto } from '@/app/actions'

type MarcaCatalogo = { nombre: string; pais_origen: string }

const TIPOS_PRODUCTO   = ['PRODUCTO','SERVICIO','ACCESORIO','REPUESTO']
const TIPOS_ABAST      = ['IMPORTADO','NACIONAL','MIXTO']
const UNIDADES         = ['UND','M2','ML','KG','LT','CJA','PAR','JGO','RLL','MTR','M3']
const MONEDAS          = ['COP','USD','EUR']

export default function NuevoProductoModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [error,       setError]      = useState('')
  const [loading,     setLoading]    = useState(false)
  const [imgUrl,      setImgUrl]     = useState('')
  const [imgDimUrl,   setImgDimUrl]  = useState('')
  const [marcas,      setMarcas]     = useState<MarcaCatalogo[]>([])
  const [marca,       setMarca]      = useState('')
  const [paisOrigen,  setPaisOrigen] = useState('')

  useEffect(() => {
    fetch('/api/marcas-catalogo')
      .then(r => r.json())
      .then((data: MarcaCatalogo[]) => setMarcas(data))
      .catch(() => {})
  }, [])

  function handleMarcaChange(nombre: string) {
    setMarca(nombre)
    const found = marcas.find(m => m.nombre === nombre)
    if (found) setPaisOrigen(found.pais_origen)
    else if (!nombre) setPaisOrigen('')
  }

  async function handleSubmit(fd: FormData) {
    setLoading(true); setError('')
    try {
      await crearProducto(fd)
      onSaved()
    } catch(e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const Input = ({ label, name, placeholder, required, type='text', defaultValue='' }: any) => (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}{required && <span className="text-red-400 ml-0.5">*</span>}</label>
      <input name={name} type={type} defaultValue={defaultValue} placeholder={placeholder}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
    </div>
  )

  const Select = ({ label, name, options, defaultValue }: any) => (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      <select name={name} defaultValue={defaultValue}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
        {options.map((o: string) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-2xl shadow-2xl max-h-[92vh] flex flex-col">

        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
          <div>
            <h2 className="text-white font-semibold text-lg">Nuevo producto</h2>
            <p className="text-zinc-500 text-xs mt-0.5">Se agregará al Maestro de productos</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <form action={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-5">

          {/* Imágenes */}
          <div className="space-y-3">
            {/* Imagen producto */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden flex items-center justify-center">
                {imgUrl
                  ? <img src={imgUrl} alt="preview" className="w-full h-full object-contain p-1" />
                  : <span className="text-2xl">📦</span>
                }
              </div>
              <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-1">URL imagen producto</label>
                <input name="imagen_url" value={imgUrl} onChange={e => setImgUrl(e.target.value)}
                  placeholder="https://… (foto principal del producto)"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {/* Imagen dimensiones */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden flex items-center justify-center">
                {imgDimUrl
                  ? <img src={imgDimUrl} alt="preview dimensiones" className="w-full h-full object-contain p-1" />
                  : <span className="text-xl text-zinc-600">📐</span>
                }
              </div>
              <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-1">URL imagen dimensiones</label>
                <input name="imagen_dimensiones_url" value={imgDimUrl} onChange={e => setImgDimUrl(e.target.value)}
                  placeholder="https://… (plano técnico o medidas)"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
              </div>
            </div>
          </div>

          {/* Identificación */}
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">Identificación</p>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Referencia" name="referencia" placeholder="T24000" required />
              <Input label="Descripción" name="descripcion" placeholder="FLAMINGO" required />
              {/* Marca — select obligatorio desde catálogo */}
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Marca <span className="text-red-400">*</span></label>
                <select
                  name="marca"
                  required
                  value={marca}
                  onChange={e => handleMarcaChange(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
                  <option value="">— Seleccionar marca —</option>
                  {marcas.map(m => <option key={m.nombre} value={m.nombre}>{m.nombre}</option>)}
                </select>
              </div>
              <Input label="Línea" name="linea" placeholder="DOWNLIGHT" />
              <Input label="Sublínea" name="sublinea" placeholder="EMPOTRADO" />
              <Input label="Código de barras" name="codigo_barras" placeholder="EAN / SKU" />
            </div>
          </div>

          {/* Tipo y medidas */}
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">Medidas y logística</p>
            <div className="grid grid-cols-3 gap-4">
              <Select label="Tipo de producto"   name="tipo_producto"       options={TIPOS_PRODUCTO}  defaultValue="PRODUCTO"  />
              <Select label="Unidad de medida"   name="unidad_medida"       options={UNIDADES}        defaultValue="UND"       />
              <Select label="Tipo abastecimiento" name="tipo_abastecimiento" options={TIPOS_ABAST}     defaultValue="IMPORTADO" />
              {/* País de origen — se llena automáticamente desde la marca */}
              <div>
                <label className="block text-xs text-zinc-400 mb-1">País de origen</label>
                <input
                  name="pais_origen"
                  value={paisOrigen}
                  onChange={e => setPaisOrigen(e.target.value)}
                  placeholder="Se llena automáticamente"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
                />
              </div>
              <Input  label="Lead time (días)"   name="lead_time_dias"      type="number" defaultValue="0" />
              <Input  label="MOQ"                name="moq"                 type="number" defaultValue="0" />
              <Input  label="Peso / Volumen"     name="peso_volumen"        placeholder="0.5kg / 30×20×10cm" />
            </div>
          </div>

          {/* Precios y stock */}
          <div>
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">Precios y stock</p>
            <div className="grid grid-cols-3 gap-4">
              <Select label="Moneda"         name="moneda"         options={MONEDAS} defaultValue="COP" />
              <Input  label="Costo unitario" name="costo_unitario" type="number" placeholder="0" />
              <Input  label="Precio venta"   name="precio_venta"   type="number" placeholder="0" />
              <Input  label="Stock mínimo"   name="stock_min"      type="number" defaultValue="0" />
              <Input  label="Stock máximo"   name="stock_max"      type="number" defaultValue="0" />
              <Input  label="Stock seguridad" name="stock_seguridad" type="number" defaultValue="0" />
            </div>
            <div className="mt-3">
              <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input type="hidden" name="permite_negativo" value="false" />
                <input type="checkbox" name="permite_negativo" value="true" className="accent-amber-500 w-4 h-4" />
                Permite stock negativo
              </label>
            </div>
          </div>

          {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
        </form>

        <div className="px-6 py-4 border-t border-zinc-800 flex gap-3 shrink-0">
          <button type="button" onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm transition-colors">
            Cancelar
          </button>
          <button form="" type="submit" disabled={loading}
            onClick={e => {
              const form = (e.target as HTMLElement).closest('.fixed')?.querySelector('form') as HTMLFormElement
              if (form) form.requestSubmit()
            }}
            className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm transition-colors disabled:opacity-50">
            {loading ? 'Guardando...' : 'Crear producto'}
          </button>
        </div>
      </div>
    </div>
  )
}
