package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.repository;

import co.edu.unipamplona.ferreteria.domain.model.CategoriaProducto;
import co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.entity.ProductoEntity;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductoJpaRepository extends JpaRepository<ProductoEntity, Long> {

    Optional<ProductoEntity> findByCodigo(String codigo);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from ProductoEntity p where p.codigo in :codigos order by p.codigo")
    List<ProductoEntity> buscarPorCodigosBloqueando(@Param("codigos") Collection<String> codigos);

    @Query("""
            select p from ProductoEntity p
            where (:soloActivos = false or p.activo = true)
              and (:activo is null or p.activo = :activo)
              and (:bajoStock = false or p.stock <= :umbral)
              and (:categoria is null or p.categoria = :categoria)
              and (:stockMin is null or p.stock >= :stockMin)
              and (:stockMax is null or p.stock <= :stockMax)
              and (:patron is null
                   or lower(p.codigo) like :patron
                   or lower(p.nombre) like :patron
                   or p.proveedorId in :proveedores)
            """)
    List<ProductoEntity> buscar(@Param("patron") String patron,
                                @Param("soloActivos") boolean soloActivos,
                                @Param("bajoStock") boolean bajoStock,
                                @Param("activo") Boolean activo,
                                @Param("umbral") int umbral,
                                @Param("categoria") CategoriaProducto categoria,
                                @Param("stockMin") Integer stockMin,
                                @Param("stockMax") Integer stockMax,
                                @Param("proveedores") Collection<Long> proveedores,
                                Sort sort);

    @Query(value = """
            select p from ProductoEntity p
            where (:soloActivos = false or p.activo = true)
              and (:activo is null or p.activo = :activo)
              and (:bajoStock = false or p.stock <= :umbral)
              and (:categoria is null or p.categoria = :categoria)
              and (:stockMin is null or p.stock >= :stockMin)
              and (:stockMax is null or p.stock <= :stockMax)
              and (:patron is null
                   or lower(p.codigo) like :patron
                   or lower(p.nombre) like :patron
                   or p.proveedorId in :proveedores)
            """,
            countQuery = """
            select count(p) from ProductoEntity p
            where (:soloActivos = false or p.activo = true)
              and (:activo is null or p.activo = :activo)
              and (:bajoStock = false or p.stock <= :umbral)
              and (:categoria is null or p.categoria = :categoria)
              and (:stockMin is null or p.stock >= :stockMin)
              and (:stockMax is null or p.stock <= :stockMax)
              and (:patron is null
                   or lower(p.codigo) like :patron
                   or lower(p.nombre) like :patron
                   or p.proveedorId in :proveedores)
            """)
    Page<ProductoEntity> buscar(@Param("patron") String patron,
                                @Param("soloActivos") boolean soloActivos,
                                @Param("bajoStock") boolean bajoStock,
                                @Param("activo") Boolean activo,
                                @Param("umbral") int umbral,
                                @Param("categoria") CategoriaProducto categoria,
                                @Param("stockMin") Integer stockMin,
                                @Param("stockMax") Integer stockMax,
                                @Param("proveedores") Collection<Long> proveedores,
                                Pageable pageable);

    @Query("select p from ProductoEntity p where p.proveedorId = :proveedorId order by lower(p.nombre), p.codigo")
    List<ProductoEntity> buscarPorProveedor(@Param("proveedorId") long proveedorId);

    @Query("select p from ProductoEntity p where p.proveedorId = :proveedorId order by lower(p.nombre), p.codigo")
    Page<ProductoEntity> buscarPorProveedor(@Param("proveedorId") long proveedorId, Pageable pageable);
}
