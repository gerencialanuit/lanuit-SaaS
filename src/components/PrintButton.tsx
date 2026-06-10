'use client'
export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-sm transition-colors flex items-center gap-2">
      🖨️ Imprimir / Guardar PDF
    </button>
  )
}
