import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'

const MINIMO_CARACTERES = 2

interface Props<T> {
  label: string
  placeholder: string
  /** Texto controlado por la pantalla: así el botón de búsqueda puede validarlo. */
  valor: string
  onCambio: (valor: string) => void
  buscar: (texto: string) => Promise<T[]>
  clave: (item: T) => string
  describir: (item: T) => ReactNode
  onElegir: (item: T) => void
  vacio: string
  autoFocus?: boolean
  maximo?: number
  error?: string
  /** Oculta visualmente la etiqueta sin quitarla del árbol accesible. */
  ocultarEtiqueta?: boolean
  /** Se ejecuta al pulsar Enter cuando el texto es un código completo. */
  onEnter?: (valor: string) => void
  /** Indica si el texto ya es un código completo y debe consultarse directamente. */
  esCodigoCompleto?: (valor: string) => boolean
}

/**
 * Combobox accesible con sugerencias: escribe 2+ caracteres, muévete con las flechas, Enter elige y
 * Escape cierra. No envía el formulario de alrededor desde la caja de búsqueda.
 */
export function BuscadorSugerencias<T>({
  label,
  placeholder,
  valor,
  onCambio,
  buscar,
  clave,
  describir,
  onElegir,
  vacio,
  autoFocus,
  maximo = 8,
  error,
  ocultarEtiqueta,
  onEnter,
  esCodigoCompleto,
}: Props<T>) {
  const id = useId()
  const listaId = `${id}-lista`
  const entrada = useRef<HTMLInputElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const q = useDebounce(valor.trim(), 300)
  const [respuesta, setRespuesta] = useState<{ q: string; items?: T[]; error?: string } | null>(null)
  // El buscador suele venir como función en línea: guardarlo en un ref evita repetir la petición en cada render.
  const buscarRef = useRef(buscar)
  useEffect(() => {
    buscarRef.current = buscar
  })

  const puedeBuscar = q.length >= MINIMO_CARACTERES

  useEffect(() => {
    if (!puedeBuscar) return
    let vigente = true
    buscarRef.current(q)
      .then(items => vigente && setRespuesta({ q, items: items.slice(0, maximo) }))
      .catch(e => vigente && setRespuesta({ q, error: e instanceof Error ? e.message : 'No se pudo buscar' }))
    return () => {
      vigente = false
    }
  }, [q, puedeBuscar, maximo])

  const actual = puedeBuscar && respuesta?.q === q ? respuesta : null
  const sugerencias = actual?.items ?? []
  const mostrar = abierto && valor.trim().length >= MINIMO_CARACTERES

  const elegir = (item: T) => {
    onElegir(item)
    onCambio('')
    setAbierto(false)
    setActivo(0)
    entrada.current?.focus()
  }

  const alTeclear = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (!sugerencias.length) return
      e.preventDefault()
      setAbierto(true)
      setActivo(i => Math.min(i + 1, sugerencias.length - 1))
    } else if (e.key === 'ArrowUp' && sugerencias.length) {
      e.preventDefault()
      setActivo(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (esCodigoCompleto?.(valor)) {
        onEnter?.(valor)
        setAbierto(false)
        return
      }
      const elegido = sugerencias[activo]
      if (mostrar && elegido) elegir(elegido)
      else onEnter?.(valor)
    } else if (e.key === 'Escape') {
      setAbierto(false)
    }
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className={ocultarEtiqueta ? 'sr-only' : 'text-sm font-medium'}>{label}</label>
      <Input
        ref={entrada}
        id={id}
        type="search"
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={mostrar && sugerencias[activo] ? `${id}-op-${activo}` : undefined}
        value={valor}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholder}
        maxLength={40}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={e => {
          onCambio(e.target.value)
          setAbierto(true)
          setActivo(0)
        }}
        onKeyDown={alTeclear}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>
      ) : null}
      {mostrar && (
        <ul
          id={listaId}
          role="listbox"
          aria-label={`Resultados para ${valor.trim()}`}
          className="absolute top-full z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md"
        >
          {!actual && <li className="px-3 py-2 text-muted-foreground">Buscando...</li>}
          {actual?.error && <li className="px-3 py-2 text-destructive">{actual.error}</li>}
          {actual && !actual.error && sugerencias.length === 0 && (
            <li className="px-3 py-2 text-muted-foreground">{vacio}</li>
          )}
          {sugerencias.map((item, i) => (
            <li
              key={clave(item)}
              id={`${id}-op-${i}`}
              role="option"
              aria-selected={i === activo}
              className={
                i === activo
                  ? 'cursor-pointer rounded-sm bg-accent px-3 py-2 text-accent-foreground'
                  : 'cursor-pointer rounded-sm px-3 py-2'
              }
              onMouseDown={e => e.preventDefault()}
              onClick={() => elegir(item)}
            >
              {describir(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
