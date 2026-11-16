package co.edu.unipamplona.ferreteria.application.port.in.command;

/** Filtros opcionales: proveedor, rango de fechas (AAAA-MM-DD, inclusivo), código de producto y código de compra. */
public record ConsultarComprasQuery(Long proveedorId, String desde, String hasta, String codigoProducto, String codigo) {

    /** Consulta sin filtro de código de compra. */
    public ConsultarComprasQuery(Long proveedorId, String desde, String hasta, String codigoProducto) {
        this(proveedorId, desde, hasta, codigoProducto, null);
    }
}
