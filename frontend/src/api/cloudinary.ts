const MAX_BYTES = 2 * 1024 * 1024
const TIPOS_PERMITIDOS = ['image/png', 'image/jpeg', 'image/webp']

interface RespuestaCloudinary {
  secure_url?: string
  error?: { message?: string }
}

export function validarImagen(archivo: File): string | null {
  if (!TIPOS_PERMITIDOS.includes(archivo.type)) return 'Formato no permitido; use JPG, PNG o WebP'
  if (archivo.size > MAX_BYTES) return 'La imagen no debe superar 2 MB'
  return null
}

export async function subirImagenRegistro(archivo: File): Promise<string> {
  const errorLocal = validarImagen(archivo)
  if (errorLocal) throw new Error(errorLocal)

  const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
  const preset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
  if (!cloud || !preset) throw new Error('La subida de imágenes no está configurada')

  const datos = new FormData()
  datos.append('file', archivo)
  datos.append('upload_preset', preset)
  datos.append('folder', 'ferreteria/avatares')

  const respuesta = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: 'POST',
    body: datos,
  })
  const cuerpo = (await respuesta.json().catch(() => ({}))) as RespuestaCloudinary
  if (!respuesta.ok || !cuerpo.secure_url) {
    throw new Error(cuerpo.error?.message ?? 'No se pudo subir la foto. Intenta de nuevo.')
  }
  return cuerpo.secure_url
}
