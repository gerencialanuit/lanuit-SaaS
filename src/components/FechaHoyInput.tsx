'use client'
/**
 * FechaHoyInput
 * Input de tipo date cuyo defaultValue es SIEMPRE la fecha local
 * del navegador del usuario, independiente de la zona horaria del servidor.
 *
 * Úsalo en server components para reemplazar:
 *   <input type="date" defaultValue={hoy} name="fecha" />
 * por:
 *   <FechaHoyInput name="fecha" />
 */
import { useEffect, useRef } from 'react'

type Props = React.InputHTMLAttributes<HTMLInputElement> & {
  name: string
  offsetDias?: number   // opcional: desplazar N días desde hoy
}

export default function FechaHoyInput({ name, offsetDias = 0, className, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const d = new Date()
    if (offsetDias) d.setDate(d.getDate() + offsetDias)
    const y   = d.getFullYear()
    const m   = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    ref.current.value = `${y}-${m}-${day}`
  }, [offsetDias])

  return (
    <input
      ref={ref}
      type="date"
      name={name}
      className={className}
      {...rest}
    />
  )
}
