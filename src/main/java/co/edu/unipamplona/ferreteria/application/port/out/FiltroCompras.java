package co.edu.unipamplona.ferreteria.application.port.out;

import java.time.LocalDate;

/** Filtros opcionales de consulta de compras: proveedor, rango de fechas inclusivo, código de producto y código de compra. */
public record FiltroCompras(Long proveedorId, LocalDate desde, LocalDate hasta, String codigoProducto, String codigo) {

    /** Consulta sin filtro de código de compra. */
    public FiltroCompras(Long proveedorId, LocalDate desde, LocalDate hasta, String codigoProducto) {
        this(proveedorId, desde, hasta, codigoProducto, null);
    }
}
