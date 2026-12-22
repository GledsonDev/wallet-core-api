package com.wallet.infrastructure.calendar;

import jakarta.enterprise.context.ApplicationScoped;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@ApplicationScoped
public class BrazilianBusinessDayUtils {

    public record AdjustedDueDate(
        LocalDate originalDate,
        LocalDate effectiveDate,
        boolean adjusted,
        String reason
    ) {}

    /** Calcula a Páscoa (algoritmo gregoriano anônimo — Meeus/Jones/Butcher) */
    public LocalDate calculateEaster(int year) {
        int a = year % 19;
        int b = year / 100;
        int c = year % 100;
        int d = b / 4;
        int e = b % 4;
        int f = (b + 8) / 25;
        int g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30;
        int i = c / 4;
        int k = c % 4;
        int l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        int month = (h + l - 7 * m + 114) / 31;
        int day = ((h + l - 7 * m + 114) % 31) + 1;
        return LocalDate.of(year, month, day);
    }

    /** 13 feriados bancários nacionais conforme FEBRABAN, CMN 4.880/2020 e Lei 14.759/2023 */
    public Map<LocalDate, String> getNationalBankHolidays(int year) {
        LocalDate easter = calculateEaster(year);
        Map<LocalDate, String> holidays = new LinkedHashMap<>();
        holidays.put(LocalDate.of(year, 1, 1), "Confraternização Universal");
        holidays.put(easter.minusDays(48), "Carnaval (Segunda-feira)");
        holidays.put(easter.minusDays(47), "Carnaval (Terça-feira)");
        holidays.put(easter.minusDays(2), "Sexta-Feira da Paixão");
        holidays.put(LocalDate.of(year, 4, 21), "Tiradentes");
        holidays.put(LocalDate.of(year, 5, 1), "Dia do Trabalho");
        holidays.put(easter.plusDays(60), "Corpus Christi");
        holidays.put(LocalDate.of(year, 9, 7), "Independência do Brasil");
        holidays.put(LocalDate.of(year, 10, 12), "Nossa Senhora Aparecida");
        holidays.put(LocalDate.of(year, 11, 2), "Finados");
        holidays.put(LocalDate.of(year, 11, 15), "Proclamação da República");
        holidays.put(LocalDate.of(year, 11, 20), "Dia da Consciência Negra");
        holidays.put(LocalDate.of(year, 12, 25), "Natal");
        return holidays;
    }

    /** Último dia de semana do ano (sem expediente bancário ao público / compensações) */
    public LocalDate getLastWeekdayOfYear(int year) {
        LocalDate d = LocalDate.of(year, 12, 31);
        while (d.getDayOfWeek() == DayOfWeek.SATURDAY || d.getDayOfWeek() == DayOfWeek.SUNDAY) {
            d = d.minusDays(1);
        }
        return d;
    }

    /** Retorna o motivo pelo qual a data não é útil para vencimento, ou null se for dia útil */
    public String getNonBusinessDayReason(LocalDate date) {
        DayOfWeek dow = date.getDayOfWeek();
        if (dow == DayOfWeek.SATURDAY) return "Sábado";
        if (dow == DayOfWeek.SUNDAY) return "Domingo";

        String holiday = getNationalBankHolidays(date.getYear()).get(date);
        if (holiday != null) return holiday;

        if (date.equals(getLastWeekdayOfYear(date.getYear()))) {
            return "Último dia útil do ano (sem expediente ao público)";
        }
        return null;
    }

    public boolean isBusinessDay(LocalDate date) {
        return getNonBusinessDayReason(date) == null;
    }

    /** Prorroga a data para o próximo dia útil bancário caso caia em fim de semana ou feriado */
    public AdjustedDueDate adjustToNextBusinessDay(LocalDate nominalDate) {
        LocalDate current = nominalDate;
        List<String> reasons = new ArrayList<>();

        while (true) {
            String reason = getNonBusinessDayReason(current);
            if (reason == null) break;
            if (!reasons.contains(reason)) {
                reasons.add(reason);
            }
            current = current.plusDays(1);
        }

        boolean adjusted = !current.equals(nominalDate);
        return new AdjustedDueDate(
            nominalDate,
            current,
            adjusted,
            adjusted ? String.join(", ", reasons) : null
        );
    }
}