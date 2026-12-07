package co.edu.unipamplona.ferreteria.application.service;

import co.edu.unipamplona.ferreteria.application.port.in.SeedResult;
import co.edu.unipamplona.ferreteria.application.port.in.SeedUseCase;
import co.edu.unipamplona.ferreteria.application.port.out.AlmacenPdfPort;
import co.edu.unipamplona.ferreteria.application.port.out.DatosNegocio;
import co.edu.unipamplona.ferreteria.application.port.out.GeneradorPdfPort;
import co.edu.unipamplona.ferreteria.application.port.out.TransaccionPort;
import co.edu.unipamplona.ferreteria.application.port.out.CompraRepositoryPort;
import co.edu.unipamplona.ferreteria.application.port.out.DataCleanupPort;
import co.edu.unipamplona.ferreteria.application.port.out.FacturaRepositoryPort;
import co.edu.unipamplona.ferreteria.application.port.out.NumeracionFacturaPort;
import co.edu.unipamplona.ferreteria.application.port.out.ProductoRepositoryPort;
import co.edu.unipamplona.ferreteria.application.port.out.ProveedorRepositoryPort;
import co.edu.unipamplona.ferreteria.domain.service.PoliticaAcceso;
import co.edu.unipamplona.ferreteria.domain.model.*;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Seed de datos de desarrollo: reinicia la base (borra lo existente) y crea 100 registros por entidad.
 *
 * <p>Las fechas se calculan con el reloj del negocio (America/Bogota) en el momento de ejecutar, no
 * están fijas: cada ejecución deja ventas de hoy, una historia reciente para la gráfica y compras
 * anteriores, así el inicio, el reporte diario y la tendencia siempre tienen datos. La base sí se
 * reinicia: es un reset de demostración, se ejecuta a mano con {@code POST /api/seed} o
 * {@code scripts/seed.sh}.</p>
 *
 * <p>Cada producto del catálogo trae una foto real publicada en Cloudinary; la URL se asigna antes de
 * guardar el producto para que quede persistida.</p>
 *
 * <p>Orden de borrado: facturas (con líneas) → compras (con líneas) → productos → proveedores →
 * numeración de facturas. Esto evita violaciones de clave foránea por el cascade de las entidades.</p>
 *
 * <p>Si Cloudinary está configurado, cada factura sembrada también genera y publica su PDF con la
 * plantilla nueva; si no, la factura queda con {@code pdfUrl} nulo y el seed igual termina.</p>
 */
public class SeedService implements SeedUseCase {

    private static final Logger log = LoggerFactory.getLogger(SeedService.class);
    private static final int CANTIDAD = 100;
    /** Productos con stock en el umbral de "stock bajo" (0 y 0 muestran también "Agotado"). */
    private static final int[] STOCK_BAJO = {0, 0, 1, 2, 3, 5};
    /** Facturas emitidas hoy; la última se anula para llenar la tarjeta de facturas anuladas. */
    private static final int FACTURAS_HOY = 7;
    /** Días hacia atrás que cubre el historial de compras (de hace 90 a ayer). */
    private static final int DIAS_COMPRA_MAX = 90;

    /** Giros comerciales de proveedores; combinados con las zonas dan 100 nombres únicos. */
    private static final List<String> GIROS_PROVEEDOR = List.of(
            "Distribuidora Ferretera", "Comercializadora de Aceros", "Depósito de Materiales",
            "Almacén de Pinturas", "Suministros Eléctricos", "Distribuciones Hidráulicas",
            "Ferretería Industrial", "Importadora de Herramientas", "Cementos y Agregados",
            "Soluciones en Adhesivos");

    /** Zonas de la región para variar los nombres de proveedores. */
    private static final List<String> ZONAS_PROVEEDOR = List.of(
            "del Norte", "de Cúcuta", "del Oriente", "La Frontera", "Los Andes",
            "del Zulia", "Villa del Rosario", "del Catatumbo", "San José de Cúcuta", "de Pamplona");

    /** Nombres de clientes persona; 10 nombres x 5 apellidos dan 50 clientes únicos. */
    private static final List<String> NOMBRES_CLIENTE = List.of(
            "Carlos", "María", "Andrés", "Laura", "Jhon",
            "Ana", "Luis", "Diana", "Pedro", "Sandra");

    /** Apellidos de clientes persona. */
    private static final List<String> APELLIDOS_CLIENTE = List.of(
            "Rodríguez", "Pérez", "Gómez", "Martínez", "García");

    /** Tipos de empresa; 5 tipos x 10 razones sociales dan 50 clientes empresa únicos. */
    private static final List<String> TIPOS_EMPRESA = List.of(
            "Constructora", "Inversiones", "Comercializadora", "Ingeniería", "Maderas");

    /** Razones sociales de clientes empresa. */
    private static final List<String> NOMBRES_EMPRESA = List.of(
            "Los Andes", "La Frontera", "El Oriente", "San José", "Villa del Rosario",
            "El Catatumbo", "Cúcuta", "El Zulia", "Pamplona", "Norte de Santander");

    /** Tipos de vía usados para variar direcciones. */
    private static final List<String> TIPOS_VIA = List.of("Calle", "Carrera", "Avenida", "Diagonal");

    /** Barrios de Cúcuta usados para variar direcciones. */
    private static final List<String> BARRIOS = List.of(
            "Centro", "Caobos", "La Riviera", "El Prado", "Barrio Blanco",
            "San Mateo", "Quinta Bosch", "La Libertad", "Ceci", "Los Pinos");

    /** Fila del catálogo sembrado: nombre, categoría, precio base y foto real. */
    private record ProductoSeed(String nombre, CategoriaProducto categoria, long precio, String imagenUrl) {}

    /** Catálogo de 100 productos con foto real publicada en Cloudinary. */
    private static final List<ProductoSeed> CATALOGO = List.of(
            new ProductoSeed("Martillo de uña 16 oz", CategoriaProducto.HERRAMIENTAS, 28900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796584727/ferreteria/productos/p-001.jpg"),
            new ProductoSeed("Martillo de bola 24 oz", CategoriaProducto.HERRAMIENTAS, 31900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585045/ferreteria/productos/p-002.jpg"),
            new ProductoSeed("Destornillador Phillips #2", CategoriaProducto.HERRAMIENTAS, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796584827/ferreteria/productos/p-003.jpg"),
            new ProductoSeed("Destornillador plano 1/4\"", CategoriaProducto.HERRAMIENTAS, 11900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796584861/ferreteria/productos/p-004.jpg"),
            new ProductoSeed("Llave ajustable 10\"", CategoriaProducto.HERRAMIENTAS, 34500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585060/ferreteria/productos/p-005.png"),
            new ProductoSeed("Llave de combinación 1/2\"", CategoriaProducto.HERRAMIENTAS, 18900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585070/ferreteria/productos/p-006.jpg"),
            new ProductoSeed("Alicate de presión 10\"", CategoriaProducto.HERRAMIENTAS, 26900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585088/ferreteria/productos/p-007.jpg"),
            new ProductoSeed("Serrucho 18\"", CategoriaProducto.HERRAMIENTAS, 27900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585093/ferreteria/productos/p-008.jpg"),
            new ProductoSeed("Formón 1\"", CategoriaProducto.HERRAMIENTAS, 22900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585097/ferreteria/productos/p-009.jpg"),
            new ProductoSeed("Maceta de goma 16 oz", CategoriaProducto.HERRAMIENTAS, 19900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585102/ferreteria/productos/p-010.jpg"),
            new ProductoSeed("Flexómetro 5 m", CategoriaProducto.MEDICION, 18500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585146/ferreteria/productos/p-011.jpg"),
            new ProductoSeed("Nivel de burbuja 24\"", CategoriaProducto.MEDICION, 23900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585154/ferreteria/productos/p-012.jpg"),
            new ProductoSeed("Escuadra de carpintero 12\"", CategoriaProducto.MEDICION, 15900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585166/ferreteria/productos/p-013.jpg"),
            new ProductoSeed("Metro plegable 2 m", CategoriaProducto.MEDICION, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585176/ferreteria/productos/p-014.jpg"),
            new ProductoSeed("Calibrador Vernier 150 mm", CategoriaProducto.MEDICION, 74900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585181/ferreteria/productos/p-015.jpg"),
            new ProductoSeed("Plomada 8 oz", CategoriaProducto.MEDICION, 13900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585189/ferreteria/productos/p-016.jpg"),
            new ProductoSeed("Regla de aluminio 1 m", CategoriaProducto.MEDICION, 16900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585195/ferreteria/productos/p-017.jpg"),
            new ProductoSeed("Cinta métrica 8 m", CategoriaProducto.MEDICION, 21900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585201/ferreteria/productos/p-018.jpg"),
            new ProductoSeed("Nivel láser 360°", CategoriaProducto.MEDICION, 289900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585205/ferreteria/productos/p-019.png"),
            new ProductoSeed("Micrómetro exterior 0-25 mm", CategoriaProducto.MEDICION, 129900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585210/ferreteria/productos/p-020.jpg"),
            new ProductoSeed("Cinta aislante", CategoriaProducto.ELECTRICO, 4500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585217/ferreteria/productos/p-021.jpg"),
            new ProductoSeed("Toma corriente doble", CategoriaProducto.ELECTRICO, 11200L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585222/ferreteria/productos/p-022.jpg"),
            new ProductoSeed("Interruptor sencillo", CategoriaProducto.ELECTRICO, 8900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585227/ferreteria/productos/p-023.jpg"),
            new ProductoSeed("Breaker 20 A", CategoriaProducto.ELECTRICO, 24900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585238/ferreteria/productos/p-024.jpg"),
            new ProductoSeed("Cable THHN 12 AWG (10 m)", CategoriaProducto.ELECTRICO, 38900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585243/ferreteria/productos/p-025.jpg"),
            new ProductoSeed("Roseta eléctrica", CategoriaProducto.ELECTRICO, 6900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585248/ferreteria/productos/p-026.jpg"),
            new ProductoSeed("Extensión eléctrica 5 m", CategoriaProducto.ELECTRICO, 27900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585255/ferreteria/productos/p-027.jpg"),
            new ProductoSeed("Multímetro digital", CategoriaProducto.ELECTRICO, 89900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585260/ferreteria/productos/p-028.jpg"),
            new ProductoSeed("Ponchadora de cable", CategoriaProducto.ELECTRICO, 54900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585270/ferreteria/productos/p-029.jpg"),
            new ProductoSeed("Canaleta PVC 2 m", CategoriaProducto.ELECTRICO, 14900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585281/ferreteria/productos/p-030.jpg"),
            new ProductoSeed("Codo PVC 1/2\"", CategoriaProducto.PLOMERIA, 3200L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586472/ferreteria/productos/p-031.jpg"),
            new ProductoSeed("Tubo PVC 1/2\" x 3 m", CategoriaProducto.PLOMERIA, 12800L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585289/ferreteria/productos/p-032.jpg"),
            new ProductoSeed("Tee PVC 1/2\"", CategoriaProducto.PLOMERIA, 3600L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586476/ferreteria/productos/p-033.jpg"),
            new ProductoSeed("Llave de paso 1/2\"", CategoriaProducto.PLOMERIA, 22900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585296/ferreteria/productos/p-034.jpg"),
            new ProductoSeed("Sifón lavamanos 1 1/4\"", CategoriaProducto.PLOMERIA, 18900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586239/ferreteria/productos/p-035.jpg"),
            new ProductoSeed("Manguera de jardín 15 m", CategoriaProducto.PLOMERIA, 45900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585314/ferreteria/productos/p-036.jpg"),
            new ProductoSeed("Grifo de lavaplatos", CategoriaProducto.PLOMERIA, 67900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585321/ferreteria/productos/p-037.jpg"),
            new ProductoSeed("Unión universal PVC 1/2\"", CategoriaProducto.PLOMERIA, 5400L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585326/ferreteria/productos/p-038.jpg"),
            new ProductoSeed("Pegamento PVC 1/4 galón", CategoriaProducto.PLOMERIA, 34900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585347/ferreteria/productos/p-039.jpg"),
            new ProductoSeed("Cinta teflón", CategoriaProducto.PLOMERIA, 2900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585364/ferreteria/productos/p-040.jpg"),
            new ProductoSeed("Pintura blanca 1 galón", CategoriaProducto.PINTURA, 45900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585385/ferreteria/productos/p-041.jpg"),
            new ProductoSeed("Brocha 3\"", CategoriaProducto.PINTURA, 7900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585423/ferreteria/productos/p-042.jpg"),
            new ProductoSeed("Rodillo 9\"", CategoriaProducto.PINTURA, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585465/ferreteria/productos/p-043.jpg"),
            new ProductoSeed("Bandeja para rodillo", CategoriaProducto.PINTURA, 8900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585470/ferreteria/productos/p-044.jpg"),
            new ProductoSeed("Lija de agua #220", CategoriaProducto.PINTURA, 1900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585478/ferreteria/productos/p-045.jpg"),
            new ProductoSeed("Espátula 2\"", CategoriaProducto.PINTURA, 9900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585483/ferreteria/productos/p-046.jpg"),
            new ProductoSeed("Thinner 1 galón", CategoriaProducto.PINTURA, 28900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585488/ferreteria/productos/p-047.jpg"),
            new ProductoSeed("Pintura anticorrosiva 1/4 galón", CategoriaProducto.PINTURA, 26900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586263/ferreteria/productos/p-048.jpg"),
            new ProductoSeed("Cinta de enmascarar 1\"", CategoriaProducto.PINTURA, 4900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585513/ferreteria/productos/p-049.jpg"),
            new ProductoSeed("Cubeta de pintura 5 gal", CategoriaProducto.PINTURA, 15900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585518/ferreteria/productos/p-050.jpg"),
            new ProductoSeed("Tornillo drywall 1\" (100 u)", CategoriaProducto.TORNILLERIA, 6800L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585528/ferreteria/productos/p-051.png"),
            new ProductoSeed("Tornillo autorroscante 2\" (50 u)", CategoriaProducto.TORNILLERIA, 8900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586681/ferreteria/productos/p-052-v3.jpg"),
            new ProductoSeed("Perno hexagonal 3/8\" (10 u)", CategoriaProducto.TORNILLERIA, 11900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585586/ferreteria/productos/p-053.jpg"),
            new ProductoSeed("Tuerca hexagonal 3/8\" (20 u)", CategoriaProducto.TORNILLERIA, 5900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585592/ferreteria/productos/p-054.jpg"),
            new ProductoSeed("Arandela plana 3/8\" (20 u)", CategoriaProducto.TORNILLERIA, 3900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585597/ferreteria/productos/p-055.jpg"),
            new ProductoSeed("Clavo de acero 2\" (1 kg)", CategoriaProducto.TORNILLERIA, 7900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585602/ferreteria/productos/p-056.jpg"),
            new ProductoSeed("Tornillo tirafondo 3\" (20 u)", CategoriaProducto.TORNILLERIA, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585608/ferreteria/productos/p-057.jpg"),
            new ProductoSeed("Remache pop 1/8\" (50 u)", CategoriaProducto.TORNILLERIA, 9900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585614/ferreteria/productos/p-058.jpg"),
            new ProductoSeed("Ancla de expansión 1/4\" (10 u)", CategoriaProducto.TORNILLERIA, 14900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585626/ferreteria/productos/p-059.jpg"),
            new ProductoSeed("Varilla roscada 3/8\" x 1 m", CategoriaProducto.TORNILLERIA, 16900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585631/ferreteria/productos/p-060.jpg"),
            new ProductoSeed("Cemento gris 50 kg", CategoriaProducto.CONSTRUCCION, 38500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585646/ferreteria/productos/p-061.jpg"),
            new ProductoSeed("Arena lavada (bulto)", CategoriaProducto.CONSTRUCCION, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585651/ferreteria/productos/p-062.jpg"),
            new ProductoSeed("Cal hidratada 25 kg", CategoriaProducto.CONSTRUCCION, 21900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585664/ferreteria/productos/p-063.jpg"),
            new ProductoSeed("Ladrillo tolete (unidad)", CategoriaProducto.CONSTRUCCION, 1800L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585671/ferreteria/productos/p-064.jpg"),
            new ProductoSeed("Bloque de concreto 15 cm", CategoriaProducto.CONSTRUCCION, 3400L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585676/ferreteria/productos/p-065.jpg"),
            new ProductoSeed("Varilla corrugada 3/8\" x 6 m", CategoriaProducto.CONSTRUCCION, 24900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585681/ferreteria/productos/p-066.jpg"),
            new ProductoSeed("Malla electrosoldada 6x6", CategoriaProducto.CONSTRUCCION, 89900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585696/ferreteria/productos/p-067.jpg"),
            new ProductoSeed("Mortero seco 40 kg", CategoriaProducto.CONSTRUCCION, 32900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586686/ferreteria/productos/p-068-v3.jpg"),
            new ProductoSeed("Yeso de construcción 25 kg", CategoriaProducto.CONSTRUCCION, 27900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585714/ferreteria/productos/p-069.jpg"),
            new ProductoSeed("Teja de zinc 3 m", CategoriaProducto.CONSTRUCCION, 45900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585833/ferreteria/productos/p-070.jpg"),
            new ProductoSeed("Pegamento de contacto 1/4 galón", CategoriaProducto.ADHESIVOS, 18900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585849/ferreteria/productos/p-071.jpg"),
            new ProductoSeed("Silicona transparente", CategoriaProducto.ADHESIVOS, 8900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586689/ferreteria/productos/p-072-v3.jpg"),
            new ProductoSeed("Pegamento epóxico 2 componentes", CategoriaProducto.ADHESIVOS, 22900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585857/ferreteria/productos/p-073.jpg"),
            new ProductoSeed("Cinta doble faz 1\"", CategoriaProducto.ADHESIVOS, 7900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585864/ferreteria/productos/p-074.jpg"),
            new ProductoSeed("Pegamento para madera 1/2 galón", CategoriaProducto.ADHESIVOS, 24900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585869/ferreteria/productos/p-075.jpg"),
            new ProductoSeed("Silicona sanitaria blanca", CategoriaProducto.ADHESIVOS, 11900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586514/ferreteria/productos/p-076.jpg"),
            new ProductoSeed("Adhesivo instantáneo 3 g", CategoriaProducto.ADHESIVOS, 5900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585886/ferreteria/productos/p-077.jpg"),
            new ProductoSeed("Masilla acrílica 1/4 galón", CategoriaProducto.ADHESIVOS, 16900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586692/ferreteria/productos/p-078-v3.jpg"),
            new ProductoSeed("Espuma expansiva 750 ml", CategoriaProducto.ADHESIVOS, 27900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585908/ferreteria/productos/p-079.jpg"),
            new ProductoSeed("Sellador de poliuretano", CategoriaProducto.ADHESIVOS, 23900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586695/ferreteria/productos/p-080-v3.jpg"),
            new ProductoSeed("Bombillo LED 9 W", CategoriaProducto.ILUMINACION, 9500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585920/ferreteria/productos/p-081.jpg"),
            new ProductoSeed("Bombillo LED 12 W", CategoriaProducto.ILUMINACION, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585925/ferreteria/productos/p-082.jpg"),
            new ProductoSeed("Panel LED 18 W", CategoriaProducto.ILUMINACION, 45900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585932/ferreteria/productos/p-083.jpg"),
            new ProductoSeed("Lámpara LED de emergencia", CategoriaProducto.ILUMINACION, 39900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796585977/ferreteria/productos/p-084.jpg"),
            new ProductoSeed("Reflector LED 50 W", CategoriaProducto.ILUMINACION, 67900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586001/ferreteria/productos/p-085.jpg"),
            new ProductoSeed("Tubo LED 18 W", CategoriaProducto.ILUMINACION, 18900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586013/ferreteria/productos/p-086.jpg"),
            new ProductoSeed("Sensor de movimiento", CategoriaProducto.ILUMINACION, 24900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586021/ferreteria/productos/p-087.jpg"),
            new ProductoSeed("Dicroico LED 7 W", CategoriaProducto.ILUMINACION, 14900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586026/ferreteria/productos/p-088.jpg"),
            new ProductoSeed("Tira LED 5 m", CategoriaProducto.ILUMINACION, 29900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586033/ferreteria/productos/p-089.jpg"),
            new ProductoSeed("Lámpara colgante", CategoriaProducto.ILUMINACION, 89900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586040/ferreteria/productos/p-090.jpg"),
            new ProductoSeed("Candado de seguridad 50 mm", CategoriaProducto.SEGURIDAD, 21500L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586045/ferreteria/productos/p-091.jpg"),
            new ProductoSeed("Guantes de carnaza", CategoriaProducto.SEGURIDAD, 8900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586053/ferreteria/productos/p-092.jpg"),
            new ProductoSeed("Casco de seguridad", CategoriaProducto.SEGURIDAD, 22900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586073/ferreteria/productos/p-093.jpg"),
            new ProductoSeed("Gafas de protección", CategoriaProducto.SEGURIDAD, 12900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586078/ferreteria/productos/p-094.jpg"),
            new ProductoSeed("Tapabocas N95", CategoriaProducto.SEGURIDAD, 3900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586093/ferreteria/productos/p-095.jpg"),
            new ProductoSeed("Arnés de seguridad", CategoriaProducto.SEGURIDAD, 129900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586103/ferreteria/productos/p-096.jpg"),
            new ProductoSeed("Conos de señalización", CategoriaProducto.SEGURIDAD, 18900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586109/ferreteria/productos/p-097.jpg"),
            new ProductoSeed("Botas dieléctricas", CategoriaProducto.SEGURIDAD, 139900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586124/ferreteria/productos/p-098.jpg"),
            new ProductoSeed("Chaleco reflectivo", CategoriaProducto.SEGURIDAD, 15900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586157/ferreteria/productos/p-099.jpg"),
            new ProductoSeed("Extintor ABC 10 lb", CategoriaProducto.SEGURIDAD, 109900L,
                    "https://res.cloudinary.com/rln6jzqz/image/upload/v1796586163/ferreteria/productos/p-100.jpg")
    );

    private final ProveedorRepositoryPort proveedores;
    private final ProductoRepositoryPort productos;
    private final CompraRepositoryPort compras;
    private final FacturaRepositoryPort facturas;
    private final NumeracionFacturaPort numeracion;
    private final DataCleanupPort cleanup;
    private final GeneradorPdfPort pdf;
    private final AlmacenPdfPort almacenPdf;
    private final DatosNegocio negocio;
    private final TransaccionPort transaccion;
    private final PoliticaAcceso acceso;
    private final Clock reloj;

    public SeedService(ProveedorRepositoryPort proveedores, ProductoRepositoryPort productos,
                       CompraRepositoryPort compras, FacturaRepositoryPort facturas,
                       NumeracionFacturaPort numeracion, DataCleanupPort cleanup,
                       GeneradorPdfPort pdf, AlmacenPdfPort almacenPdf, DatosNegocio negocio,
                       TransaccionPort transaccion, PoliticaAcceso acceso, Clock reloj) {
        this.proveedores = proveedores;
        this.productos = productos;
        this.compras = compras;
        this.facturas = facturas;
        this.numeracion = numeracion;
        this.cleanup = cleanup;
        this.pdf = pdf;
        this.almacenPdf = almacenPdf;
        this.negocio = negocio;
        this.transaccion = transaccion;
        this.acceso = acceso;
        this.reloj = reloj;
    }

    /** Resetea la base y seedea 100 registros por cada entidad principal, con las fechas de hoy. */
    public SeedResult ejecutar() {
        return transaccion.ejecutar(() -> {
            acceso.asegurarAdmin(admin(), "ejecutar el seed");

            Instant ahora = reloj.instant();
            LocalDate hoy = LocalDate.now(reloj);

            resetearBase();

            List<Proveedor> proveedorList = crearProveedores(ahora);
            List<Producto> productoList = crearProductos(proveedorList, ahora);
            List<Compra> compraList = crearCompras(proveedorList, productoList, hoy, ahora);
            List<Factura> facturaList = crearFacturas(productoList, hoy, ahora);

            return SeedResult.de(proveedorList.size(), productoList.size(), compraList.size(), facturaList.size());
        });
    }

    private Actor admin() {
        return Actor.de("admin", List.of("ADMIN"));
    }

    /** Borra todas las filas en el orden correcto (respetando las relaciones de cascade). */
    private void resetearBase() {
        cleanup.limpiarTodo();
    }

    private List<Proveedor> crearProveedores(Instant ahora) {
        List<Proveedor> list = new ArrayList<>();
        for (int i = 0; i < CANTIDAD; i++) {
            String nombre = GIROS_PROVEEDOR.get(i / ZONAS_PROVEEDOR.size()) + " "
                    + ZONAS_PROVEEDOR.get(i % ZONAS_PROVEEDOR.size()) + " S.A.S.";
            String telefono = String.format("607 %03d %04d", 500 + (i * 37) % 400, 1000 + (i * 91) % 9000);
            String correo = "contacto@" + slug(nombre) + ".co";
            String direccion = String.format("%s %d # %d-%02d, %s",
                    TIPOS_VIA.get(i % TIPOS_VIA.size()),
                    1 + (i % 20),
                    5 + (i * 3) % 60,
                    1 + (i % 80),
                    BARRIOS.get(i % BARRIOS.size()));
            Proveedor p = Proveedor.registrar(nombre, telefono, correo, direccion, "admin", ahora);
            list.add(proveedores.guardar(p));
        }
        return list;
    }

    private static String slug(String texto) {
        String sinAcentos = Normalizer.normalize(texto, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return sinAcentos.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private List<Producto> crearProductos(List<Proveedor> proveedorList, Instant ahora) {
        List<Producto> list = new ArrayList<>();
        for (int i = 0; i < CATALOGO.size(); i++) {
            ProductoSeed datos = CATALOGO.get(i);
            long proveedorId = proveedorList.get(i % proveedorList.size()).getId();
            int stock = i < STOCK_BAJO.length ? STOCK_BAJO[i] : 20 + (i % 40);
            String codigoBarras = "7700000000" + String.format("%03d", i + 1);
            Producto p = Producto.registrar("P-" + String.format("%03d", i + 1),
                    datos.nombre(), BigDecimal.valueOf(datos.precio()), i % 2 == 0, stock, proveedorId,
                    "UNIDAD", datos.categoria(), codigoBarras, "admin", ahora);
            p.asignarImagen(datos.imagenUrl(), "admin", ahora);
            list.add(productos.guardar(p));
        }
        return list;
    }

    private List<Compra> crearCompras(List<Proveedor> proveedorList, List<Producto> productoList,
                                      LocalDate hoy, Instant ahora) {
        List<Compra> list = new ArrayList<>();
        for (int i = 0; i < CANTIDAD; i++) {
            long proveedorId = proveedorList.get(i % proveedorList.size()).getId();
            // De hace 90 días a ayer, sin fechas futuras.
            int diasAtras = 1 + (i * (DIAS_COMPRA_MAX - 1)) / (CANTIDAD - 1);
            LocalDate fecha = hoy.minusDays(diasAtras);
            List<LineaCompra> lineas = new ArrayList<>();
            for (int j = 0; j < 3; j++) {
                int idx = (i * 3 + j) % productoList.size();
                Producto p = productoList.get(idx);
                lineas.add(new LineaCompra(p.getCodigo(), p.getNombre(), 10 + j,
                        Dinero.de(BigDecimal.valueOf(5000 + j * 1000))));
            }
            Compra c = Compra.registrar(proveedorId, fecha, hoy, "admin", ahora, lineas);
            list.add(compras.guardar(c));
        }
        return list;
    }

    private List<Factura> crearFacturas(List<Producto> productoList, LocalDate hoy, Instant ahora) {
        List<Factura> list = new ArrayList<>();
        ZoneId zona = reloj.getZone();
        for (int i = 0; i < CANTIDAD; i++) {
            // Las primeras son de hoy; el resto se reparte un día por factura hacia atrás.
            int diasAtras = i < FACTURAS_HOY ? 0 : i - FACTURAS_HOY + 1;
            LocalDate dia = hoy.minusDays(diasAtras);
            Instant fecha = dia.atTime(8 + (i % 10), (i * 7) % 60).atZone(zona).toInstant();
            int anio = dia.getYear();
            NumeroFactura numero = NumeroFactura.de(anio, numeracion.siguienteSecuencia(anio));
            List<LineaFactura> lineas = new ArrayList<>();
            for (int j = 0; j < 3; j++) {
                int idx = (i * 3 + j) % productoList.size();
                Producto p = productoList.get(idx);
                lineas.add(new LineaFactura(p.getCodigo(), p.getNombre(), 2 + j,
                        Dinero.de(BigDecimal.valueOf(15000 + j * 2000)), j % 2 == 0));
            }
            String cliente = i < 50
                    ? NOMBRES_CLIENTE.get(i % NOMBRES_CLIENTE.size()) + " "
                            + APELLIDOS_CLIENTE.get(i / NOMBRES_CLIENTE.size())
                    : TIPOS_EMPRESA.get((i - 50) / 10) + " " + NOMBRES_EMPRESA.get((i - 50) % 10)
                            + " S.A.S.";
            String direccion = String.format("%s %d # %d-%02d, %s",
                    TIPOS_VIA.get((i + 2) % TIPOS_VIA.size()),
                    1 + (i % 30),
                    10 + (i * 7) % 70,
                    1 + (i % 90),
                    BARRIOS.get((i + 3) % BARRIOS.size()));
            String telefono = String.format("3%02d %03d %04d",
                    10 + (i % 40), 200 + (i * 13) % 700, 1000 + (i * 57) % 9000);
            Factura f = Factura.emitir(numero, cliente, direccion, telefono, "vendedor1", lineas, fecha);
            if (i == FACTURAS_HOY - 1) {
                f.anular("Error de digitación", "admin", fecha.plusSeconds(60));
            }
            list.add(publicarPdf(facturas.guardar(f)));
        }
        return list;
    }

    /**
     * Genera el PDF con la plantilla nueva y lo publica en Cloudinary. Si el almacen no esta
     * configurado o falla, la factura del seed se guarda igual con pdfUrl nulo.
     */
    private Factura publicarPdf(Factura factura) {
        if (!almacenPdf.disponible()) {
            return factura;
        }
        try {
            byte[] contenido = pdf.factura(factura, negocio);
            String url = almacenPdf.publicarFactura(contenido, factura.getNumero().valor());
            factura.asignarPdfUrl(url);
            return facturas.guardar(factura);
        } catch (RuntimeException e) {
            log.warn("Seed: no se pudo publicar el PDF de {}: {}", factura.getNumero().valor(), e.getMessage());
            return factura;
        }
    }
}
