package co.edu.unipamplona.ferreteria.application.port.in;

import co.edu.unipamplona.ferreteria.domain.model.Dinero;

/** Totales del historial de compras para el tablero. */
public record ResumenCompras(long comprasRegistradas, long comprasDelMes, Dinero totalDelMes) {
}
