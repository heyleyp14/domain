package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.repository;

import co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.entity.CompraEntity;
import co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.entity.LineaCompraEntity;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompraJpaRepository extends JpaRepository<CompraEntity, Long> {

    // The PostgreSQL JDBC driver binds java.time values without a declared type, so a bare
    // ":desde is null" fails with "could not determine data type of parameter". The cast gives the
    // parameter an explicit type; H2 accepts both forms, which is why the tests never caught it.
    //
    // El código de compra se deriva del id (CMP-000123): se compara el id convertido a texto con el
    // patrón de dígitos que arma CompraService.
    @Query("""
            select c from CompraEntity c
            where (:proveedorId is null or c.proveedorId = :proveedorId)
              and (cast(:desde as LocalDate) is null or c.fecha >= :desde)
              and (cast(:hasta as LocalDate) is null or c.fecha <= :hasta)
              and (:codigo is null or exists (
                    select 1 from LineaCompraEntity l where l.compra = c and l.codigoProducto = :codigo))
              and (:codigoCompra is null or cast(c.id as string) like :codigoCompra)
            order by c.fecha desc, c.id desc
            """)
    List<CompraEntity> buscar(@Param("proveedorId") Long proveedorId,
                              @Param("desde") LocalDate desde,
                              @Param("hasta") LocalDate hasta,
                              @Param("codigo") String codigo,
                              @Param("codigoCompra") String codigoCompra);

    @Query(value = """
            select c from CompraEntity c
            where (:proveedorId is null or c.proveedorId = :proveedorId)
              and (cast(:desde as LocalDate) is null or c.fecha >= :desde)
              and (cast(:hasta as LocalDate) is null or c.fecha <= :hasta)
              and (:codigo is null or exists (
                    select 1 from LineaCompraEntity l where l.compra = c and l.codigoProducto = :codigo))
              and (:codigoCompra is null or cast(c.id as string) like :codigoCompra)
            order by c.fecha desc, c.id desc
            """,
            countQuery = """
            select count(c) from CompraEntity c
            where (:proveedorId is null or c.proveedorId = :proveedorId)
              and (cast(:desde as LocalDate) is null or c.fecha >= :desde)
              and (cast(:hasta as LocalDate) is null or c.fecha <= :hasta)
              and (:codigo is null or exists (
                    select 1 from LineaCompraEntity l where l.compra = c and l.codigoProducto = :codigo))
              and (:codigoCompra is null or cast(c.id as string) like :codigoCompra)
            """)
    Page<CompraEntity> buscar(@Param("proveedorId") Long proveedorId,
                              @Param("desde") LocalDate desde,
                              @Param("hasta") LocalDate hasta,
                              @Param("codigo") String codigo,
                              @Param("codigoCompra") String codigoCompra,
                              Pageable pageable);

    @Query("select l from LineaCompraEntity l join fetch l.compra c where l.codigoProducto = :codigo order by c.fecha, c.id")
    List<LineaCompraEntity> buscarLineasPorProducto(@Param("codigo") String codigo);

    long countByFechaBetween(LocalDate desde, LocalDate hasta);

    @Query("""
            select coalesce(sum(l.precioUnitario * l.cantidad), 0)
            from LineaCompraEntity l
            where l.compra.fecha between :desde and :hasta
            """)
    BigDecimal totalEntre(@Param("desde") LocalDate desde, @Param("hasta") LocalDate hasta);
}
