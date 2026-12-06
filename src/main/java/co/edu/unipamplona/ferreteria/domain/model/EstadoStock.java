package co.edu.unipamplona.ferreteria.domain.model;

import co.edu.unipamplona.ferreteria.domain.exception.ValorInvalidoException;
import java.util.Locale;

/** Estado de existencias con el que se filtra el catálogo. */
public enum EstadoStock {
    DISPONIBLE,
    BAJO,
    AGOTADO;

    public static EstadoStock desde(String valor) {
        if (valor == null || valor.isBlank()) return null;
        try {
            return valueOf(valor.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValorInvalidoException("El estado de stock no es válido: " + valor);
        }
    }
}
