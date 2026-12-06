package co.edu.unipamplona.ferreteria.application.port.in.command;

import java.math.BigDecimal;

/** El código identifica al producto y no cambia; el stock tampoco se edita aquí (solo cambia por ventas, compras y anulaciones). */
public record EditarProductoCommand(String codigo, String nombre, BigDecimal precioBase, Boolean aplicaIva,
                                    Long proveedorId, String unidadMedida, String categoria, String codigoBarras) {

    public EditarProductoCommand(String codigo, String nombre, BigDecimal precioBase, Boolean aplicaIva, Long proveedorId) {
        this(codigo, nombre, precioBase, aplicaIva, proveedorId, null, null, null);
    }

    public EditarProductoCommand(String codigo, String nombre, BigDecimal precioBase, Boolean aplicaIva, Long proveedorId,
                                 String unidadMedida) {
        this(codigo, nombre, precioBase, aplicaIva, proveedorId, unidadMedida, null, null);
    }
}
