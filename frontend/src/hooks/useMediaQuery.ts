import { useEffect, useState } from 'react'

export function useMediaQuery(consulta: string): boolean {
  const [coincide, setCoincide] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia(consulta).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(consulta)
    const alCambiar = (evento: MediaQueryListEvent) => setCoincide(evento.matches)
    media.addEventListener('change', alCambiar)
    return () => media.removeEventListener('change', alCambiar)
  }, [consulta])

  return coincide
}

export function useEsMovil(): boolean {
  return useMediaQuery('(max-width: 639px)')
}
