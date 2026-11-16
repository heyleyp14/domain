package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.xml;

import static org.junit.jupiter.api.Assertions.*;

import co.edu.unipamplona.ferreteria.application.port.out.DatosNegocio;
import co.edu.unipamplona.ferreteria.domain.model.Dinero;
import co.edu.unipamplona.ferreteria.domain.model.LineaReporte;
import co.edu.unipamplona.ferreteria.domain.model.ReporteDiario;
import co.edu.unipamplona.ferreteria.domain.model.ResumenFactura;
import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

class GeneradorXmlAdapterTest {

    private final GeneradorXmlAdapter generador = new GeneradorXmlAdapter();

    private static final DatosNegocio NEGOCIO =
            new DatosNegocio("Ferretería & Cía", "Cúcuta", "Calle <1> # 2-3", "555-0101", "900.123.456");

    @Test
    @DisplayName("Serializa negocio, resumen, productos y facturas con los valores del reporte")
    void serializaElReporteCompleto() throws Exception {
        ReporteDiario reporte = new ReporteDiario(LocalDate.parse("2026-10-20"), 2, 1, 3,
                Dinero.de("45000"), Dinero.de("5700"), Dinero.de("50700"),
                List.of(new LineaReporte("MAR-01", "Martillo grande", 2, Dinero.de("20000"), Dinero.de("3800"), Dinero.de("23800"))),
                List.of(new ResumenFactura("FAC-2026-000001", Instant.parse("2026-10-20T15:00:00Z"), "Ana Pérez", "vendedor1",
                                Dinero.de("23800"), false),
                        new ResumenFactura("FAC-2026-000002", Instant.parse("2026-10-20T16:00:00Z"), "Beto Ruiz", "vendedor1",
                                Dinero.de("100"), true)));

        Document doc = leer(generador.reporteDiario(reporte, NEGOCIO));

        Element raiz = doc.getDocumentElement();
        assertEquals("reporte-ventas", raiz.getNodeName());
        assertEquals("2026-10-20", raiz.getAttribute("fecha"));
        assertEquals("Ferretería & Cía", texto(doc, "nombre"));
        assertEquals("Cúcuta", texto(doc, "ciudad"));
        assertEquals("Calle <1> # 2-3", texto(doc, "direccion"));
        assertEquals("900.123.456", texto(doc, "identificacion"));

        assertEquals("false", texto(doc, "sinVentas"));
        assertEquals("2", texto(doc, "facturasEmitidas"));
        assertEquals("1", texto(doc, "facturasAnuladas"));
        assertEquals("3", texto(doc, "unidadesVendidas"));
        assertEquals("45000.00", texto(doc, "subtotal"));
        assertEquals("5700.00", texto(doc, "iva"));

        NodeList productos = doc.getElementsByTagName("producto");
        assertEquals(1, productos.getLength());
        Element producto = (Element) productos.item(0);
        assertEquals("MAR-01", producto.getAttribute("codigo"));
        assertEquals("Martillo grande", producto.getAttribute("nombre"));
        assertEquals("2", producto.getAttribute("cantidad"));
        assertEquals("23800.00", hijo(producto, "total"));

        NodeList facturas = doc.getElementsByTagName("factura");
        assertEquals(2, facturas.getLength());
        Element vigente = (Element) facturas.item(0);
        assertEquals("FAC-2026-000001", vigente.getAttribute("numero"));
        assertEquals("false", vigente.getAttribute("anulada"));
        assertEquals("2026-10-20T15:00:00Z", hijo(vigente, "fecha"));
        assertEquals("Ana Pérez", hijo(vigente, "cliente"));
        assertEquals("vendedor1", hijo(vigente, "vendedor"));
        assertEquals("23800.00", hijo(vigente, "total"));
        assertEquals("true", ((Element) facturas.item(1)).getAttribute("anulada"));
    }

    @Test
    @DisplayName("Escapa los caracteres especiales para que el XML siempre se pueda parsear")
    void escapaCaracteresEspeciales() throws Exception {
        ReporteDiario reporte = new ReporteDiario(LocalDate.parse("2026-10-20"), 1, 0, 1,
                Dinero.de("100"), Dinero.CERO, Dinero.de("100"),
                List.of(new LineaReporte("A&1", "Tomate <rojo> & \"grande\"", 1, Dinero.de("100"), Dinero.CERO, Dinero.de("100"))),
                List.of(new ResumenFactura("FAC-2026-000001", Instant.parse("2026-10-20T15:00:00Z"), "Ana & Beto", "v",
                        Dinero.de("100"), false)));

        Document doc = leer(generador.reporteDiario(reporte, NEGOCIO));

        Element producto = (Element) doc.getElementsByTagName("producto").item(0);
        assertEquals("A&1", producto.getAttribute("codigo"));
        assertEquals("Tomate <rojo> & \"grande\"", producto.getAttribute("nombre"));
        assertEquals("Ana & Beto", texto(doc, "cliente"));
    }

    private static Document leer(byte[] bytes) throws Exception {
        DocumentBuilderFactory fabrica = DocumentBuilderFactory.newInstance();
        fabrica.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return fabrica.newDocumentBuilder().parse(new ByteArrayInputStream(bytes));
    }

    private static String texto(Document doc, String etiqueta) {
        return doc.getElementsByTagName(etiqueta).item(0).getTextContent();
    }

    private static String hijo(Element padre, String etiqueta) {
        return padre.getElementsByTagName(etiqueta).item(0).getTextContent();
    }
}
