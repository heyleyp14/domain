package co.edu.unipamplona.ferreteria.application.port.out;

import co.edu.unipamplona.ferreteria.domain.model.Proveedor;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Puerto de salida de proveedores. */
public interface ProveedorRepositoryPort {

    Proveedor guardar(Proveedor proveedor);

    Optional<Proveedor> buscarPorId(long id);

    /** Busca por nombre ya normalizado (minúsculas y sin espacios repetidos). */
    Optional<Proveedor> buscarPorNombre(String nombreNormalizado);

    List<Proveedor> buscarPorIds(Collection<Long> ids);

    List<Proveedor> buscar(String texto);

    /** Igual que {@link #buscar(String)}, pero devuelve solo una página y el total. */
    Pagina<Proveedor> buscar(String texto, Paginacion paginacion);

    /** Búsqueda paginada con filtro de contacto y orden. */
    default Pagina<Proveedor> buscar(String texto, String contacto, String orden, Paginacion paginacion) {
        return buscar(texto, paginacion);
    }
}
