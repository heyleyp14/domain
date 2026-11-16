package co.edu.unipamplona.ferreteria.application.port.in;

/** Documento XML listo para descargar. */
public record DocumentoXml(String nombreArchivo, byte[] contenido) { }
