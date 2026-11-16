package co.edu.unipamplona.ferreteria.application.port.out;

import co.edu.unipamplona.ferreteria.domain.model.ReporteDiario;

/** Puerto de salida para serializar el reporte diario en XML (intercambio con otros sistemas). */
public interface GeneradorXmlPort {

    byte[] reporteDiario(ReporteDiario reporte, DatosNegocio negocio);
}
