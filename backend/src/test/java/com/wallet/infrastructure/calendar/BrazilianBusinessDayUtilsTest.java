package com.wallet.infrastructure.calendar;

import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import static org.junit.jupiter.api.Assertions.*;

public class BrazilianBusinessDayUtilsTest {

    private final BrazilianBusinessDayUtils utils = new BrazilianBusinessDayUtils();

    @Test
    void shouldRollOverWeekendsAndNationalBankHolidays() {
        // Carnaval 2026 (Seg 16/02 e Ter 17/02) -> Quarta de Cinzas 18/02
        var carnaval = utils.adjustToNextBusinessDay(LocalDate.of(2026, 2, 16));
        assertTrue(carnaval.adjusted());
        assertEquals(LocalDate.of(2026, 2, 18), carnaval.effectiveDate());

        // Sexta-Feira da Paixão 03/04/2026 -> Segunda 06/04/2026
        var paixao = utils.adjustToNextBusinessDay(LocalDate.of(2026, 4, 3));
        assertTrue(paixao.adjusted());
        assertEquals(LocalDate.of(2026, 4, 6), paixao.effectiveDate());

        // Consciência Negra 20/11/2026 (sexta) -> Segunda 23/11/2026
        var consciencia = utils.adjustToNextBusinessDay(LocalDate.of(2026, 11, 20));
        assertTrue(consciencia.adjusted());
        assertEquals(LocalDate.of(2026, 11, 23), consciencia.effectiveDate());

        // Natal 25/12/2026 (sexta) -> Segunda 28/12/2026
        var natal = utils.adjustToNextBusinessDay(LocalDate.of(2026, 12, 25));
        assertTrue(natal.adjusted());
        assertEquals(LocalDate.of(2026, 12, 28), natal.effectiveDate());

        // 31/12/2026 (último dia útil sem expediente) + 01/01/2027 (Confraternização) + fim de semana -> 04/01/2027
        var virada = utils.adjustToNextBusinessDay(LocalDate.of(2026, 12, 31));
        assertTrue(virada.adjusted());
        assertEquals(LocalDate.of(2027, 1, 4), virada.effectiveDate());

        // Corpus Christi 27/05/2027 (quinta) -> Sexta 28/05/2027
        var corpus2027 = utils.adjustToNextBusinessDay(LocalDate.of(2027, 5, 27));
        assertTrue(corpus2027.adjusted());
        assertEquals(LocalDate.of(2027, 5, 28), corpus2027.effectiveDate());

        // Dia útil comum permanece inalterado
        var util = utils.adjustToNextBusinessDay(LocalDate.of(2027, 1, 5));
        assertFalse(util.adjusted());
        assertEquals(LocalDate.of(2027, 1, 5), util.effectiveDate());
    }
}