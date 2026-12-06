import type { ProductoResponse } from '@/api/domain'
import { categoriaDe } from '@/lib/categorias'
import { cn } from '@/lib/utils'

/** Product thumbnail: the image when present, otherwise the icon of its category. */
export function MiniaturaProducto({ producto, className }: { producto: ProductoResponse; className?: string }) {
  const { Icono } = categoriaDe(producto.categoria)
  return (
    <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/50', className)}>
      {producto.imagenUrl ? (
        <img src={producto.imagenUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Icono className="h-1/2 w-1/2 text-muted-foreground" aria-hidden="true" />
      )}
    </div>
  )
}
