package co.edu.unipamplona.ferreteria.testsupport;

import co.edu.unipamplona.ferreteria.application.port.out.DatosNegocio;
import co.edu.unipamplona.ferreteria.application.port.out.GeneradorXmlPort;
import co.edu.unipamplona.ferreteria.domain.model.ReporteDiario;
import java.nio.charset.StandardCharsets;

/** Doble del generador de XML: sirve para probar QUÉ reporte se serializa sin depender del formato. */
public class GeneradorXmlFalso implements GeneradorXmlPort {

    @Override
    public byte[] reporteDiario(ReporteDiario reporte, DatosNegocio negocio) {
        return ("XML " + reporte.fecha() + " " + negocio.nombre()).getBytes(StandardCharsets.UTF_8);
    }
}
