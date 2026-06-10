'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'

type Props = { initialRef?: string }

export default function BodegaScanner({ initialRef = '' }: Props) {
  const [ref,      setRef]      = useState(initialRef)
  const [scanning, setScanning] = useState(false)
  const [camError, setCamError] = useState<string | null>(null)
  const router  = useRouter()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // Buscar al presionar Enter o botón
  function buscar(r: string) {
    const clean = r.trim().toUpperCase()
    if (!clean) return
    router.push(`/bodega/stock?ref=${encodeURIComponent(clean)}`)
  }

  // Detener cámara
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    setScanning(false)
  }, [])

  // Iniciar cámara + BarcodeDetector
  async function startScan() {
    setCamError(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (!(window as any).BarcodeDetector) {
      setCamError('Tu dispositivo no soporta escaneo directo. Usa el input de texto.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setScanning(true)
    } catch {
      setCamError('No se pudo acceder a la cámara. Verifica los permisos.')
    }
  }

  // Detectar códigos en el stream de video
  useEffect(() => {
    if (!scanning) return
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const BD = (window as any).BarcodeDetector
    if (!BD) return

    const detector = new BD({ formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'code_39', 'data_matrix'] })
    let active = true

    async function detect() {
      if (!active || !videoRef.current) return
      if (videoRef.current.readyState >= 2) {
        try {
          const codes = await detector.detect(videoRef.current)
          if (codes.length > 0) {
            const raw = codes[0].rawValue as string
            stopCamera()
            buscar(raw)
            return
          }
        } catch { /* ignore */ }
      }
      if (active) requestAnimationFrame(detect)
    }

    requestAnimationFrame(detect)
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning])

  // Cleanup on unmount
  useEffect(() => () => stopCamera(), [stopCamera])

  return (
    <div className="space-y-3">

      {/* Input de búsqueda */}
      <div className="flex gap-2">
        <input
          type="text"
          value={ref}
          onChange={e => setRef(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && buscar(ref)}
          placeholder="Referencia / código de barras"
          className="flex-1 px-4 py-3.5 bg-zinc-900 border border-zinc-700 rounded-xl text-base text-white focus:outline-none focus:border-amber-500 font-mono placeholder:font-sans placeholder:text-zinc-600"
          autoFocus
        />
        <button
          onClick={() => buscar(ref)}
          className="px-5 py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-colors active:scale-95 text-lg"
        >
          🔍
        </button>
      </div>

      {/* Botón de escaneo */}
      {!scanning ? (
        <button
          onClick={startScan}
          className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-zinc-300 flex items-center justify-center gap-2 transition-colors active:scale-95"
        >
          <span className="text-lg">📷</span> Escanear con cámara
        </button>
      ) : (
        <div className="relative rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-700">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full aspect-[4/3] object-cover"
          />
          {/* Viewfinder overlay */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-48 h-48 border-2 border-amber-400 rounded-xl opacity-80">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-amber-400 rounded-tl-lg" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-amber-400 rounded-tr-lg" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-amber-400 rounded-bl-lg" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-amber-400 rounded-br-lg" />
            </div>
          </div>
          <button
            onClick={stopCamera}
            className="absolute top-3 right-3 bg-black/60 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
          >
            ✕ Cerrar
          </button>
          <p className="absolute bottom-3 left-0 right-0 text-center text-[11px] text-amber-300">
            Apunta al código QR o de barras
          </p>
        </div>
      )}

      {camError && (
        <p className="text-amber-400 text-xs bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-lg">
          {camError}
        </p>
      )}
    </div>
  )
}
