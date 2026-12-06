package co.edu.unipamplona.ferreteria.application.port.out;

import co.edu.unipamplona.ferreteria.domain.model.CategoriaProducto;
import co.edu.unipamplona.ferreteria.domain.model.EstadoStock;
import co.edu.unipamplona.ferreteria.domain.model.OrdenProductos;
import java.util.Set;

/**
 * Filtros combinables de búsqueda de productos. El texto busca en código, nombre y nombre del proveedor;
 * {@code proveedoresCoincidentes} son los ids de proveedores cuyo nombre coincide con ese texto.
 */
public record FiltroProductos(String texto, boolean soloActivos, boolean bajoStock, Boolean activo,
                              CategoriaProducto categoria, EstadoStock estadoStock, OrdenProductos orden,
                              Set<Long> proveedoresCoincidentes) {

    /** Compatibilidad con las búsquedas anteriores, sin categoría ni orden explícitos. */
    public FiltroProductos(String texto, boolean soloActivos, boolean bajoStock, Set<Long> proveedoresCoincidentes) {
        this(texto, soloActivos, bajoStock, null, null, null, OrdenProductos.NOMBRE, proveedoresCoincidentes);
    }

    /** Compatibilidad con las búsquedas que ya incluían categoría y orden. */
    public FiltroProductos(String texto, boolean soloActivos, boolean bajoStock, CategoriaProducto categoria,
                           EstadoStock estadoStock, OrdenProductos orden, Set<Long> proveedoresCoincidentes) {
        this(texto, soloActivos, bajoStock, null, categoria, estadoStock, orden, proveedoresCoincidentes);
    }
}
