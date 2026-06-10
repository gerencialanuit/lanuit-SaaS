'use client'
import { useState, useTransition } from 'react'
import { actualizarCotizacion } from '@/app/actions'

type Tercero = { id: string; nombre: string; comercial?: string | null }

type Cot = {
  id: string
  nombre_proyecto: string
  comercial_solicita: string | null
  cliente_id: string | null
  fecha_solicitud: string | null
  fecha_vigencia: string | null
  fecha_entrega_estimada: string | null
  direccion_entrega: string | null
  persona_recibe: string | null
  numero_celular: string | null
  observaciones: string | null
  encabezado: string | null
  // Condiciones comerciales
  validez_oferta: string | null
  liquidacion: string | null
  impuestos: string | null
  forma_pago: string | null
  solicitud_mercancias: string | null
  tiempo_entrega: string | null
  garantia_luminaria: string | null
  garantia_bombillo: string | null
  instalacion: string | null
  bodegaje: string | null
  transporte: string | null
  productos_descuento: string | null
  nota: string | null
  aceptacion_condiciones: string | null
}

// ── Helpers de campos ──────────────────────────────────────────────────────
const F = "w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"

function CI({ label, name, defaultValue }: { label: string; name: string; defaultValue?: string | null }) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block font-medium">{label}</label>
      <input name={name} defaultValue={defaultValue ?? ''} className={F} />
    </div>
  )
}

function CA({ label, name, defaultValue, rows = 4 }: { label: string; name: string; defaultValue?: string | null; rows?: number }) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block font-medium">{label}</label>
      <textarea name={name} defaultValue={defaultValue ?? ''} rows={rows} className={`${F} resize-y`} />
    </div>
  )
}

// ── Defaults cuando la columna aún está vacía ─────────────────────────────
const DEFAULTS = {
  validez_oferta:         '15 días calendario',
  liquidacion:            'El valor en pesos colombianos',
  impuestos:              'Valores antes de IVA',
  forma_pago:             'Si la luminaria se encuentra en stock, el pago será del 100%. Si la luminaria es por pedido, se hace el pago del 70% de anticipo para hacer el pedido a fábrica y el 30% restante 10 días antes de la entrega de la mercancía. El valor total de la compra debe ser cancelado antes del despacho de la mercancía. No se harán excepciones.',
  solicitud_mercancias:   'Es importante que el cliente haga llegar vía correo electrónico el comprobante de pago de la mercancía para que La Nuit pueda proceder a hacer los respectivos trámites con las fábricas en Europa. Este correo debe ser el del project manager que está atendiendo el proyecto.',
  tiempo_entrega:         'Por pedido, de 60 a 90 días.\n\nEl cliente reconoce y acepta que La Nuit dispone hasta de 150 hábiles para entregar la mercancía, teniendo en cuenta que la importación puede demorarse por los trámites de ingreso de mercancías al país.\n\nEs posible manejar un envío aéreo para que la mercancía llegue más rápido al país, pero el cliente debe ser quien asuma el 100% del valor de ese envío.\n\nEl cliente reconoce y acepta que por tratarse de mercancía importada y exclusiva, pueden presentarse circunstancias ajenas a La Nuit, pero que pueden retrasar los tiempos de entrega.',
  garantia_luminaria:     'De 3 a 5 años por defectos de fabricación a partir del momento de entrega del producto.\n\nEs necesario que el cliente envíe fotos del estado de la luminaria, del chip y de la conexión de la misma a la corriente.',
  garantia_bombillo:      '6 meses. Por favor conservar la factura para poder radicar las garantías.',
  instalacion:            'No está incluida.',
  bodegaje:               'Las demoras por aceptación, pago o recepción de la mercancía por parte del cliente en más de 5 días hábiles, generará un costo de bodegaje equivalente a 50,000 pesos m/c diarios por cada día que pase.',
  transporte:             'Está incluido únicamente dentro del casco urbano de la ciudad de Bogotá D.C. Para envíos a otras ciudades el transporte será cancelado contra entrega por el cliente, y el valor del mismo corresponderá a las tablas de envíos por ciudad.\n\nLa Nuit no se hace responsable por los daños que puedan ocasionarse a los productos en situaciones atípicas de transporte y entrega.\n\nEl despacho se programará conforme a las solicitudes del cliente, en términos de dirección y horarios, pero este a su vez debe tener una disponibilidad de 3 horas para recibir la mercancía.\n\nEl transportador dispone de 15 minutos para esperar ser atendido por la persona que recibirá la mercancía.',
  productos_descuento:    'Estos no tienen cambio y cuentan con 2 años de garantía para cualquiera de las marcas.',
  nota:                   'A partir de la aprobación de la presente cotización, La Nuit no acepta cambios o devoluciones.',
  aceptacion_condiciones: 'Las condiciones comerciales previamente establecidas son aceptadas por el cliente quien con la firma de aprobación de la cotización declara haberlas leído, entendido y se compromete a su estricto cumplimiento.',
}

function val(cot: Cot, key: keyof typeof DEFAULTS): string {
  return (cot[key as keyof Cot] as string | null) ?? DEFAULTS[key]
}

// ─────────────────────────────────────────────────────────────────────────────
export default function EditarCotizacionModal({ cot, terceros }: { cot: Cot; terceros: Tercero[] }) {
  const [open, setOpen]            = useState(false)
  const [condsOpen, setCondsOpen]  = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError]          = useState<string | null>(null)
  const [ok, setOk]                = useState(false)
  const [clienteId,  setClienteId]  = useState(cot.cliente_id ?? '')
  const [comercial,  setComercial]  = useState(cot.comercial_solicita ?? '')
  const comercialMap = Object.fromEntries(terceros.map(t => [t.id, t.comercial ?? '']))

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null); setOk(false)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        await actualizarCotizacion(fd)
        setOk(true)
        setTimeout(() => { setOpen(false); setOk(false) }, 900)
      } catch (err: any) {
        setError(err.message ?? 'Error al guardar')
      }
    })
  }

  return (
    <>
      {/* Botón disparador */}
      <button
        onClick={() => { setOpen(true); setError(null); setOk(false) }}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 hover:border-zinc-500 transition-colors">
        ✏️ Editar datos
      </button>

      {/* Modal principal — datos generales */}
      {open && !condsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !pending && setOpen(false)} />

          <div className="relative z-10 bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
              <h2 className="text-base font-bold text-white">Editar cotización</h2>
              <button onClick={() => !pending && setOpen(false)}
                className="text-zinc-500 hover:text-white text-xl leading-none transition-colors">×</button>
            </div>

            <form onSubmit={handleSubmit} data-cot-id={cot.id} className="px-6 py-5 space-y-5">
              <input type="hidden" name="id" value={cot.id} />

              {/* Proyecto y cliente */}
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="text-xs text-zinc-400 mb-1 block">Nombre del proyecto *</label>
                  <input name="nombre_proyecto" required defaultValue={cot.nombre_proyecto ?? ''}
                    className={F} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Comercial que solicita</label>
                  <input name="comercial_solicita" value={comercial}
                    onChange={e => setComercial(e.target.value)} className={F} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Cliente / Tercero</label>
                  <select name="cliente_id" value={clienteId}
                    onChange={e => {
                      const id = e.target.value
                      setClienteId(id)
                      if (id && comercialMap[id]) setComercial(comercialMap[id])
                    }}
                    className={F}>
                    <option value="">— Sin asignar —</option>
                    {terceros.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </div>
              </div>

              {/* Fechas */}
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Fecha solicitud</label>
                  <input type="date" name="fecha_solicitud" defaultValue={cot.fecha_solicitud ?? ''} className={F} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Vigencia hasta</label>
                  <input type="date" name="fecha_vigencia" defaultValue={cot.fecha_vigencia ?? ''} className={F} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Entrega estimada</label>
                  <input type="date" name="fecha_entrega_estimada" defaultValue={cot.fecha_entrega_estimada ?? ''} className={F} />
                </div>
              </div>

              {/* Entrega */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Dirección de entrega</label>
                  <input name="direccion_entrega" defaultValue={cot.direccion_entrega ?? ''} className={F} />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 mb-1 block">Celular</label>
                  <input name="numero_celular" defaultValue={cot.numero_celular ?? ''} className={F} />
                </div>
              </div>

              {/* Observaciones */}
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
                <textarea name="observaciones" rows={3} defaultValue={cot.observaciones ?? ''}
                  className={`${F} resize-none`} />
              </div>

              {/* Encabezado */}
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Encabezado <span className="text-zinc-600 font-normal">(texto introductorio en el PDF)</span></label>
                <textarea name="encabezado" rows={4} defaultValue={cot.encabezado ?? ''}
                  placeholder="Texto introductorio que aparece en el PDF antes de las líneas…"
                  className={`${F} resize-none`} />
              </div>

              {/* Condiciones comerciales — campos hidden con los valores actuales */}
              {/* Se incluyen para que el submit siempre los envíe aunque no se abra el modal */}
              <input type="hidden" name="validez_oferta"         defaultValue={val(cot,'validez_oferta')} />
              <input type="hidden" name="liquidacion"            defaultValue={val(cot,'liquidacion')} />
              <input type="hidden" name="impuestos"              defaultValue={val(cot,'impuestos')} />
              <input type="hidden" name="forma_pago"             defaultValue={val(cot,'forma_pago')} />
              <input type="hidden" name="solicitud_mercancias"   defaultValue={val(cot,'solicitud_mercancias')} />
              <input type="hidden" name="tiempo_entrega"         defaultValue={val(cot,'tiempo_entrega')} />
              <input type="hidden" name="garantia_luminaria"     defaultValue={val(cot,'garantia_luminaria')} />
              <input type="hidden" name="garantia_bombillo"      defaultValue={val(cot,'garantia_bombillo')} />
              <input type="hidden" name="instalacion"            defaultValue={val(cot,'instalacion')} />
              <input type="hidden" name="bodegaje"               defaultValue={val(cot,'bodegaje')} />
              <input type="hidden" name="transporte"             defaultValue={val(cot,'transporte')} />
              <input type="hidden" name="productos_descuento"    defaultValue={val(cot,'productos_descuento')} />
              <input type="hidden" name="nota"                   defaultValue={val(cot,'nota')} />
              <input type="hidden" name="aceptacion_condiciones" defaultValue={val(cot,'aceptacion_condiciones')} />

              {/* Botón abrir condiciones */}
              <button type="button" onClick={() => setCondsOpen(true)}
                className="w-full flex items-center justify-between px-4 py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-colors text-sm font-medium text-white">
                <span>Condiciones comerciales</span>
                <span className="text-amber-400 font-bold text-lg leading-none">+</span>
              </button>

              {/* Error / ok */}
              {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">⚠️ {error}</p>}
              {ok    && <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2">✓ Guardado correctamente</p>}

              {/* Acciones */}
              <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
                <button type="button" onClick={() => setOpen(false)} disabled={pending}
                  className="px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={pending}
                  className="px-5 py-2 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-black transition-colors disabled:opacity-50">
                  {pending ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal condiciones comerciales — full width */}
      {open && condsOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 backdrop-blur-sm pt-8 pb-8 px-4">
          <div className="w-full max-w-[1300px] bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
              <div>
                <h2 className="text-lg font-bold text-white">Condiciones Comerciales</h2>
                <p className="text-xs text-zinc-500 mt-0.5">Edita los valores — se guardarán al confirmar los cambios de la cotización</p>
              </div>
              <button type="button" onClick={() => setCondsOpen(false)}
                className="text-zinc-400 hover:text-white text-2xl leading-none px-2 transition-colors">×</button>
            </div>

            {/* Usamos un form separado que al confirmar actualiza los hidden inputs del form principal */}
            <CondicionesForm cot={cot} onConfirm={(vals) => {
              // Actualizar los hidden inputs del form principal via DOM
              const form = document.querySelector('form[data-cot-id="' + cot.id + '"]') as HTMLFormElement | null
              if (form) {
                Object.entries(vals).forEach(([k, v]) => {
                  const el = form.querySelector(`input[name="${k}"]`) as HTMLInputElement | null
                  if (el) el.value = v
                })
              }
              setCondsOpen(false)
            }} />
          </div>
        </div>
      )}
    </>
  )
}

// ── Sub-componente de condiciones (no-form, usa callbacks) ────────────────────
function CondicionesForm({ cot, onConfirm }: { cot: Cot; onConfirm: (vals: Record<string, string>) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({
    validez_oferta:         val(cot, 'validez_oferta'),
    liquidacion:            val(cot, 'liquidacion'),
    impuestos:              val(cot, 'impuestos'),
    forma_pago:             val(cot, 'forma_pago'),
    solicitud_mercancias:   val(cot, 'solicitud_mercancias'),
    tiempo_entrega:         val(cot, 'tiempo_entrega'),
    garantia_luminaria:     val(cot, 'garantia_luminaria'),
    garantia_bombillo:      val(cot, 'garantia_bombillo'),
    instalacion:            val(cot, 'instalacion'),
    bodegaje:               val(cot, 'bodegaje'),
    transporte:             val(cot, 'transporte'),
    productos_descuento:    val(cot, 'productos_descuento'),
    nota:                   val(cot, 'nota'),
    aceptacion_condiciones: val(cot, 'aceptacion_condiciones'),
  })

  const set = (k: string, v: string) => setVals(prev => ({ ...prev, [k]: v }))

  return (
    <>
      <div className="p-6 grid grid-cols-3 gap-5">
        {/* Col 1 */}
        <div className="space-y-4">
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Validez de la Oferta</label>
            <input value={vals.validez_oferta} onChange={e => set('validez_oferta', e.target.value)} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Liquidación</label>
            <input value={vals.liquidacion} onChange={e => set('liquidacion', e.target.value)} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Impuestos</label>
            <input value={vals.impuestos} onChange={e => set('impuestos', e.target.value)} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Garantía del Bombillo</label>
            <textarea value={vals.garantia_bombillo} onChange={e => set('garantia_bombillo', e.target.value)} rows={3} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Instalación</label>
            <textarea value={vals.instalacion} onChange={e => set('instalacion', e.target.value)} rows={2} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Productos en Descuento</label>
            <textarea value={vals.productos_descuento} onChange={e => set('productos_descuento', e.target.value)} rows={3} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
        </div>

        {/* Col 2 */}
        <div className="space-y-4">
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Forma de Pago</label>
            <textarea value={vals.forma_pago} onChange={e => set('forma_pago', e.target.value)} rows={6} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Solicitud de Mercancía a Europa</label>
            <textarea value={vals.solicitud_mercancias} onChange={e => set('solicitud_mercancias', e.target.value)} rows={5} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Bodegaje</label>
            <textarea value={vals.bodegaje} onChange={e => set('bodegaje', e.target.value)} rows={4} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
        </div>

        {/* Col 3 */}
        <div className="space-y-4">
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Tiempo de Entrega</label>
            <textarea value={vals.tiempo_entrega} onChange={e => set('tiempo_entrega', e.target.value)} rows={8} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Garantía de la Luminaria</label>
            <textarea value={vals.garantia_luminaria} onChange={e => set('garantia_luminaria', e.target.value)} rows={4} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Transporte</label>
            <textarea value={vals.transporte} onChange={e => set('transporte', e.target.value)} rows={6} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Nota</label>
            <textarea value={vals.nota} onChange={e => set('nota', e.target.value)} rows={2} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
          <div><label className="text-xs text-zinc-400 mb-1 block font-medium">Aceptación de Condiciones Comerciales</label>
            <textarea value={vals.aceptacion_condiciones} onChange={e => set('aceptacion_condiciones', e.target.value)} rows={3} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-y focus:outline-none focus:border-amber-500" /></div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-zinc-800 flex justify-end">
        <button type="button" onClick={() => onConfirm(vals)}
          className="bg-amber-500 hover:bg-amber-400 text-black font-semibold px-6 py-2 rounded-lg text-sm transition-colors">
          Confirmar condiciones
        </button>
      </div>
    </>
  )
}
