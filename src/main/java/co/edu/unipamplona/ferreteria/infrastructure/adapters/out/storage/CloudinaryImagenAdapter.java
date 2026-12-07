package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.storage;

import co.edu.unipamplona.ferreteria.application.port.out.AlmacenImagenPort;
import co.edu.unipamplona.ferreteria.application.exception.AlmacenamientoNoDisponibleException;
import com.cloudinary.Cloudinary;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Publica las fotos de producto en Cloudinary, con la misma credencial que los PDFs de factura. */
@Component
public class CloudinaryImagenAdapter implements AlmacenImagenPort {

    private static final String CARPETA = "ferreteria/productos";

    private final Cloudinary cloudinary;
    private final String presetSinFirma;

    @Autowired
    public CloudinaryImagenAdapter(@Value("${ferreteria.cloudinary.url:}") String url,
                                   @Value("${ferreteria.cloudinary.cloud-name:}") String nombreNube,
                                   @Value("${ferreteria.cloudinary.upload-preset:}") String preset) {
        this(construir(url, nombreNube, preset), preset == null || preset.isBlank() ? null : preset);
    }

    CloudinaryImagenAdapter(Cloudinary cloudinary, String presetSinFirma) {
        this.cloudinary = cloudinary;
        this.presetSinFirma = presetSinFirma;
    }

    private static Cloudinary construir(String url, String nombreNube, String preset) {
        if (url != null && !url.isBlank()) return new Cloudinary(url);
        if (nombreNube != null && !nombreNube.isBlank() && preset != null && !preset.isBlank()) {
            Map<String, Object> config = new HashMap<>();
            config.put("cloud_name", nombreNube);
            config.put("secure", true);
            return new Cloudinary(config);
        }
        return null;
    }

    @Override
    public boolean disponible() {
        return cloudinary != null;
    }

    @Override
    public String publicarImagen(byte[] contenido, String codigo) {
        if (cloudinary == null) throw new AlmacenamientoNoDisponibleException("Cloudinary no está configurado");
        if (contenido == null || contenido.length == 0) throw new AlmacenamientoNoDisponibleException("La imagen está vacía");
        if (codigo == null || codigo.isBlank()) throw new AlmacenamientoNoDisponibleException("El producto no tiene código");
        try {
            Map<?, ?> resultado = presetSinFirma == null
                    ? cloudinary.uploader().upload(contenido, opcionesFirmadas(codigo))
                    : cloudinary.uploader().unsignedUpload(contenido, presetSinFirma, opcionesSinFirma(codigo));
            Object url = resultado.get("secure_url");
            if (url == null) throw new AlmacenamientoNoDisponibleException("Cloudinary no devolvió la URL de la imagen");
            return url.toString();
        } catch (IOException e) {
            throw new AlmacenamientoNoDisponibleException("No se pudo publicar la imagen en Cloudinary", e);
        }
    }

    @Override
    public void eliminarImagen(String codigo) {
        if (cloudinary == null) throw new AlmacenamientoNoDisponibleException("Cloudinary no está configurado");
        if (codigo == null || codigo.isBlank()) return;
        try {
            cloudinary.uploader().destroy(identificador(codigo), new HashMap<>());
        } catch (IOException e) {
            throw new AlmacenamientoNoDisponibleException("No se pudo eliminar la imagen de Cloudinary", e);
        }
    }

    private Map<String, Object> opcionesFirmadas(String codigo) {
        Map<String, Object> opciones = new HashMap<>();
        opciones.put("public_id", identificador(codigo));
        opciones.put("overwrite", true);
        opciones.put("invalidate", true);
        opciones.put("resource_type", "image");
        return opciones;
    }

    /**
     * La subida sin firma (upload preset) rechaza {@code overwrite} e {@code invalidate}; solo admite
     * un conjunto reducido de parámetros.
     */
    private Map<String, Object> opcionesSinFirma(String codigo) {
        Map<String, Object> opciones = new HashMap<>();
        opciones.put("public_id", identificador(codigo));
        opciones.put("resource_type", "image");
        return opciones;
    }

    private String identificador(String codigo) {
        return CARPETA + "/" + codigo.trim().toLowerCase(Locale.ROOT);
    }
}
