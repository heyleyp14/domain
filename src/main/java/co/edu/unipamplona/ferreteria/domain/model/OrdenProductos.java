package co.edu.unipamplona.ferreteria.domain.model;

import co.edu.unipamplona.ferreteria.domain.exception.ValorInvalidoException;
import java.util.Locale;

/** Orden en que se presentan los productos del catálogo. */
public enum OrdenProductos {
    NOMBRE,
    PRECIO_ASC,
    PRECIO_DESC,
    STOCK_ASC,
    STOCK_DESC;

    public static OrdenProductos desde(String valor) {
        if (valor == null || valor.isBlank()) return NOMBRE;
        try {
            return valueOf(valor.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValorInvalidoException("El orden no es válido: " + valor);
        }
    }
}
