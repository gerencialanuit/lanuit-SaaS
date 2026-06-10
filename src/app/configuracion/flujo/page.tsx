import FlujoProceso from '@/components/FlujoProceso'

export default function FlujoProcesoPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Flujo del Sistema</h1>
        <p className="text-zinc-500 text-sm mt-0.5">
          Mapa visual del proceso completo — desde la oportunidad comercial hasta el recaudo y el inventario
        </p>
      </div>
      <FlujoProceso />
    </div>
  )
}
