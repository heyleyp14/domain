package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.xml;

import co.edu.unipamplona.ferreteria.application.port.out.DatosNegocio;
import co.edu.unipamplona.ferreteria.application.port.out.GeneradorXmlPort;
import co.edu.unipamplona.ferreteria.domain.model.Dinero;
import co.edu.unipamplona.ferreteria.domain.model.LineaReporte;
import co.edu.unipamplona.ferreteria.domain.model.ReporteDiario;
import co.edu.unipamplona.ferreteria.domain.model.ResumenFactura;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.format.DateTimeFormatter;
import javax.xml.stream.XMLOutputFactory;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamWriter;
import org.springframework.stereotype.Component;

/**
 * Reporte diario en XML con StAX del JDK: sin dependencias nuevas y con escapado correcto de textos.
 * Los valores van en formato neutro (decimales con punto y fechas ISO) para que otro sistema los lea.
 */
@Component
public class GeneradorXmlAdapter implements GeneradorXmlPort {

    private static final DateTimeFormatter FECHA_HORA = DateTimeFormatter.ISO_INSTANT;

    @Override
    public byte[] reporteDiario(ReporteDiario r, DatosNegocio negocio) {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        try {
            XMLStreamWriter x = XMLOutputFactory.newFactory()
                    .createXMLStreamWriter(salida, StandardCharsets.UTF_8.name());
            x.writeStartDocument(StandardCharsets.UTF_8.name(), "1.0");
            x.writeStartElement("reporte-ventas");
            x.writeAttribute("fecha", r.fecha().toString());

            x.writeStartElement("negocio");
            texto(x, "nombre", negocio.nombre());
            texto(x, "identificacion", negocio.identificacion());
            texto(x, "ciudad", negocio.ciudad());
            texto(x, "direccion", negocio.direccion());
            texto(x, "telefono", negocio.telefono());
            x.writeEndElement();

            x.writeStartElement("resumen");
            texto(x, "sinVentas", Boolean.toString(r.sinVentas()));
            texto(x, "facturasEmitidas", Integer.toString(r.facturasEmitidas()));
            texto(x, "facturasAnuladas", Integer.toString(r.facturasAnuladas()));
            texto(x, "unidadesVendidas", Integer.toString(r.unidadesVendidas()));
            dinero(x, "subtotal", r.subtotal());
            dinero(x, "iva", r.iva());
            dinero(x, "total", r.total());
            x.writeEndElement();

            x.writeStartElement("productos");
            for (LineaReporte l : r.productos()) {
                x.writeStartElement("producto");
                x.writeAttribute("codigo", l.codigoProducto());
                x.writeAttribute("nombre", l.nombreProducto());
                x.writeAttribute("cantidad", Integer.toString(l.cantidad()));
                dinero(x, "subtotal", l.subtotal());
                dinero(x, "iva", l.iva());
                dinero(x, "total", l.total());
                x.writeEndElement();
            }
            x.writeEndElement();

            x.writeStartElement("facturas");
            for (ResumenFactura f : r.facturas()) {
                x.writeStartElement("factura");
                x.writeAttribute("numero", f.numero());
                x.writeAttribute("anulada", Boolean.toString(f.anulada()));
                texto(x, "fecha", FECHA_HORA.format(f.fecha()));
                texto(x, "cliente", f.cliente());
                texto(x, "vendedor", f.vendedor());
                dinero(x, "total", f.total());
                x.writeEndElement();
            }
            x.writeEndElement();

            x.writeEndElement();
            x.writeEndDocument();
            x.flush();
            x.close();
        } catch (XMLStreamException e) {
            throw new IllegalStateException("No se pudo generar el XML del reporte diario", e);
        }
        return salida.toByteArray();
    }

    private static void texto(XMLStreamWriter x, String nombre, String valor) throws XMLStreamException {
        x.writeStartElement(nombre);
        x.writeCharacters(valor == null ? "" : valor);
        x.writeEndElement();
    }

    private static void dinero(XMLStreamWriter x, String nombre, Dinero valor) throws XMLStreamException {
        texto(x, nombre, valor.valor().toPlainString());
    }
}
