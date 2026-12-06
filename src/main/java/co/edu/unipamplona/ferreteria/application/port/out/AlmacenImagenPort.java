package co.edu.unipamplona.ferreteria.application.port.out;

/** Almacenamiento externo de las fotos de producto (Cloudinary en producción). */
public interface AlmacenImagenPort {

    default boolean disponible() {
        return true;
    }

    /** Publica la imagen y devuelve su URL segura. */
    String publicarImagen(byte[] contenido, String codigo);

    /** Elimina la imagen asociada al código; si no existe, no falla. */
    void eliminarImagen(String codigo);
}
