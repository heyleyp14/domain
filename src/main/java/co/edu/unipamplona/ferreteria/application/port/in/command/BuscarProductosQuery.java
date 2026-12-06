package co.edu.unipamplona.ferreteria.application.port.in.command;

/** Todos los filtros son opcionales y combinables. El texto busca en código, nombre y nombre del proveedor. */
public record BuscarProductosQuery(String texto, Boolean soloActivos, Boolean bajoStock, String activo, String categoria,
                                   String estadoStock, String orden) {

    public BuscarProductosQuery(String texto, Boolean soloActivos, Boolean bajoStock) {
        this(texto, soloActivos, bajoStock, null, null, null, null);
    }

    public BuscarProductosQuery(String texto, Boolean soloActivos, Boolean bajoStock, String categoria,
                                String estadoStock, String orden) {
        this(texto, soloActivos, bajoStock, null, categoria, estadoStock, orden);
    }
}
