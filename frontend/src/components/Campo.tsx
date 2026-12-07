import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Input } from './ui/input'

interface BaseProps {
  id: string
  label: string
  error?: string
  ayuda?: string
  className?: string
  ocultarEtiqueta?: boolean
  controlClassName?: string
}

function Envoltura({ id, label, error, ayuda, className, ocultarEtiqueta, children }: BaseProps & { children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('text-sm font-medium', ocultarEtiqueta && 'sr-only')}>{label}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>
      ) : ayuda ? (
        <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{ayuda}</p>
      ) : null}
    </div>
  )
}

type TextoProps = BaseProps & Omit<ComponentProps<'input'>, 'id'>

/** Text input with its label, help and inline error, wired for screen readers. */
export function CampoTexto({ id, label, error, ayuda, className, ocultarEtiqueta, controlClassName, ...props }: TextoProps) {
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} className={className} ocultarEtiqueta={ocultarEtiqueta}>
      <Input
        id={id}
        className={controlClassName}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
        {...props}
      />
    </Envoltura>
  )
}

type SelectProps = BaseProps & Omit<ComponentProps<'select'>, 'id'>

/** Native select with the same label, help and error wiring as `CampoTexto`. */
export function CampoSelect({ id, label, error, ayuda, className, ocultarEtiqueta, controlClassName, children, ...props }: SelectProps) {
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} className={className} ocultarEtiqueta={ocultarEtiqueta}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
        className={cn('flex h-10 w-full cursor-pointer rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50', controlClassName)}
        {...props}
      >
        {children}
      </select>
    </Envoltura>
  )
}

type AreaProps = BaseProps & Omit<ComponentProps<'textarea'>, 'id'>

/** Multiline field with the same label, help and error wiring as `CampoTexto`. */
export function CampoArea({ id, label, error, ayuda, className, ...props }: AreaProps) {
  return (
    <Envoltura id={id} label={label} error={error} ayuda={ayuda} className={className}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
        className="flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
    </Envoltura>
  )
}
