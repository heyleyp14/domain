import { buscarCompras } from '@/api/compras'
import type { CompraResponse } from '@/api/domain'
import { formatearDia } from '@/lib/fecha'
import { formatearPesos } from '@/lib/formato'
import { BuscadorSugerencias } from './BuscadorSugerencias'

interface Props {
  valor: string
  onCambio: (valor: string) => void
  onElegir: (compra: CompraResponse) => void
  autoFocus?: boolean
  error?: string
  ocultarEtiqueta?: boolean
  onEnter?: (valor: string) => void
  esCodigoCompleto?: (valor: string) => boolean
}

/** Busca compras por código completo o parcial mientras se escribe (mínimo 2 caracteres). */
export function BuscadorCompras({
  valor,
  onCambio,
  onElegir,
  autoFocus,
  error,
  ocultarEtiqueta,
  onEnter,
  esCodigoCompleto,
}: Props) {
  return (
    <BuscadorSugerencias<CompraResponse>
      label="Código de compra"
      placeholder="CMP-000001 o parte del código"
      valor={valor}
      onCambio={onCambio}
      buscar={texto => buscarCompras(texto).then(r => r.compras)}
      clave={c => c.codigo}
      onElegir={onElegir}
      vacio="No se encontraron compras"
      autoFocus={autoFocus}
      error={error}
      ocultarEtiqueta={ocultarEtiqueta}
      onEnter={onEnter}
      esCodigoCompleto={esCodigoCompleto}
      describir={c => (
        <>
          <strong className="font-medium">{c.codigo}</strong> · {c.proveedorNombre} · {formatearDia(c.fecha)} ·{' '}
          {formatearPesos(c.total)}
        </>
      )}
    />
  )
}
