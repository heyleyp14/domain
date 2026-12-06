package co.edu.unipamplona.ferreteria.domain.model;

import co.edu.unipamplona.ferreteria.domain.exception.ValorInvalidoException;
import java.util.Locale;

/** Categorías comerciales del catálogo. Se usan para filtrar y para elegir el ícono cuando no hay foto. */
public enum CategoriaProducto {
    HERRAMIENTAS("Herramientas"),
    MEDICION("Medición"),
    ELECTRICO("Eléctrico"),
    PLOMERIA("Plomería"),
    PINTURA("Pintura"),
    TORNILLERIA("Tornillería"),
    CONSTRUCCION("Construcción"),
    ADHESIVOS("Adhesivos"),
    ILUMINACION("Iluminación"),
    SEGURIDAD("Seguridad");

    private final String etiqueta;

    CategoriaProducto(String etiqueta) {
        this.etiqueta = etiqueta;
    }

    public String etiqueta() {
        return etiqueta;
    }

    /** Categoría por defecto cuando el producto no la indica. */
    public static CategoriaProducto deRegistro(String valor) {
        return valor == null || valor.isBlank() ? HERRAMIENTAS : desde(valor);
    }

    public static CategoriaProducto desde(String valor) {
        if (valor == null || valor.isBlank()) return HERRAMIENTAS;
        try {
            return valueOf(valor.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValorInvalidoException("La categoría no es válida: " + valor);
        }
    }
}
