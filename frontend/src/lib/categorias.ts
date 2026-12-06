import {
  Blocks,
  Droplets,
  Hammer,
  Layers,
  Lightbulb,
  Paintbrush,
  Ruler,
  Shield,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { CategoriaProducto } from '@/api/domain'

export interface CategoriaInfo {
  valor: CategoriaProducto
  etiqueta: string
  Icono: LucideIcon
}

/** Debe coincidir con CategoriaProducto del dominio. El ícono es el respaldo cuando no hay foto. */
export const CATEGORIAS: CategoriaInfo[] = [
  { valor: 'HERRAMIENTAS', etiqueta: 'Herramientas', Icono: Wrench },
  { valor: 'MEDICION', etiqueta: 'Medición', Icono: Ruler },
  { valor: 'ELECTRICO', etiqueta: 'Eléctrico', Icono: Zap },
  { valor: 'PLOMERIA', etiqueta: 'Plomería', Icono: Droplets },
  { valor: 'PINTURA', etiqueta: 'Pintura', Icono: Paintbrush },
  { valor: 'TORNILLERIA', etiqueta: 'Tornillería', Icono: Blocks },
  { valor: 'CONSTRUCCION', etiqueta: 'Construcción', Icono: Hammer },
  { valor: 'ADHESIVOS', etiqueta: 'Adhesivos', Icono: Layers },
  { valor: 'ILUMINACION', etiqueta: 'Iluminación', Icono: Lightbulb },
  { valor: 'SEGURIDAD', etiqueta: 'Seguridad', Icono: Shield },
]

export function categoriaDe(valor?: string): CategoriaInfo {
  return CATEGORIAS.find((categoria) => categoria.valor === valor) ?? CATEGORIAS[0]
}
