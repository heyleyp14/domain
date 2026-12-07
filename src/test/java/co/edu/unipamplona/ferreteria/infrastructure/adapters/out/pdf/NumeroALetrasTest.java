package co.edu.unipamplona.ferreteria.infrastructure.adapters.out.pdf;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import co.edu.unipamplona.ferreteria.domain.model.Dinero;
import org.junit.jupiter.api.Test;

class NumeroALetrasTest {

    @Test
    void escribePesosEnEnteros() {
        assertEquals("cero pesos", NumeroALetras.pesos(Dinero.CERO));
        assertEquals("dos pesos", NumeroALetras.pesos(Dinero.de("1.50")));
        assertEquals("veintitrés mil ochocientos pesos", NumeroALetras.pesos(Dinero.de("23800")));
    }

    @Test
    void aplicaApocopesAntesDelSustantivo() {
        assertEquals("veintiún pesos", NumeroALetras.pesos(Dinero.de("21")));
        assertEquals("treinta y un pesos", NumeroALetras.pesos(Dinero.de("31")));
        assertEquals("ciento un pesos", NumeroALetras.pesos(Dinero.de("101")));
    }

    @Test
    void cubreMilesMillonesYCienes() {
        assertEquals("cien pesos", NumeroALetras.pesos(Dinero.de("100")));
        assertEquals("cien mil pesos", NumeroALetras.pesos(Dinero.de("100000")));
        assertEquals("un millón de pesos", NumeroALetras.pesos(Dinero.de("1000000")));
        assertEquals("dos millones de pesos", NumeroALetras.pesos(Dinero.de("2000000")));
        assertEquals("mil millones de pesos", NumeroALetras.pesos(Dinero.de("1000000000")));
    }

    @Test
    void redondeaUnValorLargoConCentavos() {
        assertEquals("un millón doscientos treinta y cuatro mil quinientos sesenta y ocho pesos",
                NumeroALetras.pesos(Dinero.de("1234567.89")));
    }

    @Test
    void rechazaValoresFueraDeRango() {
        assertThrows(IllegalArgumentException.class,
                () -> NumeroALetras.pesos(Dinero.de("1000000000000")));
    }
}
