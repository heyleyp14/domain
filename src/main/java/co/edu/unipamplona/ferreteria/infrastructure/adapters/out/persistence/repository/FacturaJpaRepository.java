package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.repository;

import co.edu.unipamplona.ferreteria.infrastructure.adapters.out.persistence.entity.FacturaEntity;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FacturaJpaRepository extends JpaRepository<FacturaEntity, Long> {

    Optional<FacturaEntity> findByNumero(String numero);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from FacturaEntity f where f.numero = :numero")
    Optional<FacturaEntity> buscarPorNumeroBloqueando(@Param("numero") String numero);

    @Query("select f from FacturaEntity f where f.fecha >= :desde and f.fecha < :hasta order by f.fecha, f.id")
    List<FacturaEntity> buscarEmitidasEntre(@Param("desde") Instant desde, @Param("hasta") Instant hasta);

    @Query(value = "select f from FacturaEntity f where (:patron is null or lower(f.numero) like :patron"
            + " or lower(f.clienteNombre) like :patron)"
            + " and (:anulada is null"
            + " or (:anulada = true and f.estado = co.edu.unipamplona.ferreteria.domain.model.EstadoFactura.ANULADA)"
            + " or (:anulada = false and f.estado = co.edu.unipamplona.ferreteria.domain.model.EstadoFactura.EMITIDA))"
            + " and f.fecha >= :desde",
            countQuery = "select count(f) from FacturaEntity f where (:patron is null or lower(f.numero) like :patron"
                    + " or lower(f.clienteNombre) like :patron)"
                    + " and (:anulada is null"
                    + " or (:anulada = true and f.estado = co.edu.unipamplona.ferreteria.domain.model.EstadoFactura.ANULADA)"
                    + " or (:anulada = false and f.estado = co.edu.unipamplona.ferreteria.domain.model.EstadoFactura.EMITIDA))"
                    + " and f.fecha >= :desde")
    Page<FacturaEntity> buscar(@Param("patron") String patron, @Param("anulada") Boolean anulada,
                               @Param("desde") Instant desde, Pageable pageable);
}
