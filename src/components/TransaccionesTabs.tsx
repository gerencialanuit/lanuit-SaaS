'use client'
import { useState } from 'react'
import { fechaHoy } from '@/lib/dates'

const TABS = ['Órdenes de Compra', 'Detalle OC', 'Importaciones', 'Recepciones', 'Tránsitos']

function Select({ name, label, required, options, empty }: {
  name: string; label: string; required?: boolean
  options: { value: string; label: string }[]; empty?: string
}) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block">{label}{required ? ' *' : ''}</label>
      <select name={name} required={required}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
        <option value="">{empty ?? 'Seleccionar…'}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

function Input({ name, label, type = 'text', required, defaultValue, placeholder }: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string; placeholder?: string
}) {
  return (
    <div>
      <label className="text-xs text-zinc-400 mb-1 block">{label}{required ? ' *' : ''}</label>
      <input name={name} type={type} required={required} defaultValue={defaultValue}
        placeholder={placeholder} step={type === 'number' ? 'any' : undefined}
        min={type === 'number' ? '0' : undefined}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
    </div>
  )
}

function Table({ headers, rows, empty }: { headers: string[]; rows: React.ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-zinc-400 border-b border-zinc-800 text-xs">
            {headers.map(h => <th key={h} className="text-left px-4 py-3">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {rows.length === 0
            ? <tr><td colSpan={headers.length} className="px-4 py-12 text-center text-zinc-500">{empty}</td></tr>
            : rows.map((row, i) => (
              <tr key={i} className="hover:bg-zinc-900 transition-colors">
                {row.map((cell, j) => <td key={j} className="px-4 py-2 text-sm text-zinc-300">{cell}</td>)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}

export default function TransaccionesTabs(props: any) {
  const [tab, setTab] = useState(0)
  const { ocs, ocDetalle, importaciones, recepciones, transitos,
          productos, ubicaciones, terceros, ocIds, impIds, actions } = props
  const hoy = fechaHoy()  // fecha local del navegador del usuario

  const prodOpts   = productos.map((p: any)   => ({ value: p.referencia, label: `${p.referencia} — ${p.descripcion}` }))
  const ubOpts     = ubicaciones.map((u: any)  => ({ value: u.codigo, label: `${u.codigo} — ${u.nombre}` }))
  const tercOpts   = terceros.map((t: any)     => ({ value: t.id_tercero, label: `${t.id_tercero} — ${t.nombre}` }))
  const ocOpts     = ocIds.map((id: string)    => ({ value: id, label: id }))
  const impOpts    = impIds.map((id: string)   => ({ value: id, label: id }))

  const tagEstado = (e: string) => {
    const c: Record<string, string> = {
      PENDIENTE: 'bg-yellow-500/20 text-yellow-400', EN_TRANSITO: 'bg-blue-500/20 text-blue-400',
      RECIBIDO: 'bg-green-500/20 text-green-400', CANCELADO: 'bg-red-500/20 text-red-400'
    }
    return <span className={`px-2 py-0.5 rounded-full text-xs ${c[e] ?? 'bg-zinc-800 text-zinc-400'}`}>{e}</span>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Transacciones</h1>
        <p className="text-zinc-400 text-sm">OCs · Importaciones · Recepciones · Tránsitos</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-zinc-800">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)}
            className={`px-4 py-2 text-sm rounded-t-lg transition-colors ${tab === i
              ? 'bg-zinc-950 text-amber-400 border border-b-0 border-zinc-800 font-semibold'
              : 'text-zinc-400 hover:text-white'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* ── TAB 0: Órdenes de Compra */}
      {tab === 0 && (
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="font-semibold text-white mb-4">Nueva OC</h2>
            <form action={actions.crearOC} className="space-y-3">
              <Input name="proveedor" label="Proveedor" placeholder="Nombre del proveedor" />
              <Input name="fecha" label="Fecha" type="date" defaultValue={hoy} required />
              <Input name="total" label="Total" type="number" placeholder="0" />
              <Select name="moneda" label="Moneda"
                options={[{ value: 'COP', label: 'COP' }, { value: 'USD', label: 'USD' }, { value: 'EUR', label: 'EUR' }]} />
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm">
                Crear OC
              </button>
            </form>
          </div>
          <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="font-semibold text-white">Órdenes de compra</h2>
            </div>
            <Table
              headers={['ID OC', 'Proveedor', 'Fecha', 'Estado', 'Moneda', 'Total']}
              empty="Sin órdenes de compra"
              rows={ocs.map((o: any) => [
                <span className="font-mono text-amber-400 text-xs">{o.id_oc}</span>,
                o.proveedor ?? '—', o.fecha ?? '—',
                tagEstado(o.estado ?? 'PENDIENTE'),
                o.moneda ?? 'COP',
                `$${Number(o.total ?? 0).toLocaleString()}`
              ])}
            />
          </div>
        </div>
      )}

      {/* ── TAB 1: Detalle OC */}
      {tab === 1 && (
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="font-semibold text-white mb-4">Agregar línea OC</h2>
            <form action={actions.crearOCDetalle} className="space-y-3">
              <Select name="oc_id" label="OC" required options={ocOpts} empty="Seleccionar OC…" />
              <Select name="referencia" label="Referencia" required options={prodOpts} />
              <Input name="descripcion" label="Descripción" />
              <Input name="cantidad" label="Cantidad" type="number" required />
              <Input name="costo" label="Costo unitario" type="number" />
              <Input name="eta" label="ETA (fecha estimada)" type="date" />
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm">
                Agregar línea
              </button>
            </form>
          </div>
          <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="font-semibold text-white">Líneas de OC</h2>
            </div>
            <Table
              headers={['OC', 'Referencia', 'Descripción', 'Cantidad', 'Costo', 'ETA', 'Estado']}
              empty="Sin líneas registradas"
              rows={ocDetalle.map((d: any) => [
                <span className="font-mono text-amber-400 text-xs">{d.oc_id}</span>,
                <span className="font-mono text-xs">{d.referencia}</span>,
                d.descripcion ?? '—',
                Number(d.cantidad ?? 0).toLocaleString(),
                `$${Number(d.costo ?? 0).toLocaleString()}`,
                d.eta ?? '—',
                tagEstado(d.estado ?? 'PENDIENTE'),
              ])}
            />
          </div>
        </div>
      )}

      {/* ── TAB 2: Importaciones */}
      {tab === 2 && (
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="font-semibold text-white mb-4">Nueva importación</h2>
            <form action={actions.crearImportacion} className="space-y-3">
              <Select name="oc_id" label="OC asociada" options={ocOpts} empty="— ninguna —" />
              <Input name="eta" label="ETA (llegada estimada)" type="date" />
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm">
                Crear importación
              </button>
            </form>
          </div>
          <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="font-semibold text-white">Importaciones</h2>
            </div>
            <Table
              headers={['ID Importación', 'OC', 'ETA', 'Estado']}
              empty="Sin importaciones"
              rows={importaciones.map((i: any) => [
                <span className="font-mono text-amber-400 text-xs">{i.id_importacion}</span>,
                i.oc_id ?? '—', i.eta ?? '—',
                tagEstado(i.estado ?? 'EN_TRANSITO'),
              ])}
            />
          </div>
        </div>
      )}

      {/* ── TAB 3: Recepciones */}
      {tab === 3 && (
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="font-semibold text-white mb-4">Registrar recepción</h2>
            <form action={actions.crearRecepcion} className="space-y-3">
              <Select name="oc_id" label="OC" options={ocOpts} empty="— ninguna —" />
              <Select name="importacion_id" label="Importación" options={impOpts} empty="— ninguna —" />
              <Select name="referencia" label="Referencia" required options={prodOpts} />
              <Input name="cantidad" label="Cantidad" type="number" required />
              <Input name="fecha" label="Fecha" type="date" defaultValue={hoy} required />
              <Select name="ubicacion_destino" label="Bodega destino" required options={ubOpts} />
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
                <textarea name="observaciones" rows={2}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-none" />
              </div>
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm">
                Registrar recepción
              </button>
            </form>
          </div>
          <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="font-semibold text-white">Recepciones</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Cada recepción genera un movimiento ENTRADA automático</p>
            </div>
            <Table
              headers={['ID', 'OC', 'Referencia', 'Cantidad', 'Destino', 'Fecha']}
              empty="Sin recepciones"
              rows={recepciones.map((r: any) => [
                <span className="font-mono text-xs text-amber-400">{r.id_recepcion}</span>,
                r.oc_id ?? '—',
                <span className="font-mono text-xs">{r.referencia}</span>,
                Number(r.cantidad ?? 0).toLocaleString(),
                r.ubicacion_destino ?? '—', r.fecha ?? '—',
              ])}
            />
          </div>
        </div>
      )}

      {/* ── TAB 4: Tránsitos */}
      {tab === 4 && (
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-1 bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="font-semibold text-white mb-4">Nuevo tránsito</h2>
            <form action={actions.crearTransito} className="space-y-3">
              <Select name="producto" label="Producto" options={prodOpts} />
              <Select name="origen" label="Origen" options={ubOpts} />
              <Select name="destino" label="Destino" options={ubOpts} />
              <Input name="fecha_salida" label="Fecha salida" type="date" defaultValue={hoy} />
              <Input name="eta" label="ETA llegada" type="date" />
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm">
                Registrar tránsito
              </button>
            </form>
          </div>
          <div className="col-span-2 bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="font-semibold text-white">Tránsitos activos</h2>
            </div>
            <Table
              headers={['ID', 'Producto', 'Origen', 'Destino', 'Salida', 'ETA', 'Estado']}
              empty="Sin tránsitos"
              rows={transitos.map((t: any) => [
                <span className="font-mono text-xs text-amber-400">{t.id_transito}</span>,
                <span className="font-mono text-xs">{t.producto}</span>,
                t.origen ?? '—', t.destino ?? '—',
                t.fecha_salida ?? '—', t.eta ?? '—',
                tagEstado(t.estado ?? 'EN_TRANSITO'),
              ])}
            />
          </div>
        </div>
      )}
    </div>
  )
}
