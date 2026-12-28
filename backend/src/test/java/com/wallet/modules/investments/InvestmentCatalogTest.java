package com.wallet.modules.investments;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class InvestmentCatalogTest {

    private final InvestmentService service = new InvestmentService();

    @Test
    @DisplayName("CDB Liquidez Diária possui liquidez D+0 e incidência de IOF/IR")
    void cdbDailyLiquidityRules() {
        var cdb = service.findCatalog("CDB_DI_LIQ");
        assertEquals("DAILY_D0", cdb.redemptionRule());
        assertEquals(0, cdb.settlementDays());
        assertEquals(0, cdb.lockupDays());
        assertFalse(cdb.taxExempt());
        assertTrue(cdb.iofApplicable());
    }

    @Test
    @DisplayName("Tesouro Selic liquida em D+1 útil")
    void tesouroSelicSettlement() {
        var selic = service.findCatalog("TESOURO_SELIC");
        assertEquals("D_PLUS_1", selic.redemptionRule());
        assertEquals(1, selic.settlementDays());
        assertFalse(selic.taxExempt());
    }

    @Test
    @DisplayName("LCI possui carência de 90 dias e isenção de IR/IOF para PF")
    void lciLockupAndTaxExemption() {
        var lci = service.findCatalog("LCI_SAMSUNG");
        assertEquals("LOCKED_CARENCIA", lci.redemptionRule());
        assertEquals(90, lci.lockupDays());
        assertTrue(lci.taxExempt());
        assertFalse(lci.iofApplicable());
    }

    @Test
    @DisplayName("CDB Prefixado 2028 permite resgate somente no vencimento")
    void prefixedCdbMaturityRule() {
        var pref = service.findCatalog("CDB_PREFIXADO_2028");
        assertEquals("AT_MATURITY", pref.redemptionRule());
        assertEquals(24, pref.maturityMonths());
        assertFalse(pref.iofApplicable());
    }

    @Test
    @DisplayName("Multimercado, ETF BOVA11 e FII HGLG11 liquidam em D+2 úteis com composição somando 100%")
    void dPlus2ProductsAndComposition() {
        for (String code : new String[]{"FUNDO_INVESTBACK", "ETF_BOVA11", "FII_HGLG11"}) {
            var item = service.findCatalog(code);
            assertEquals("D_PLUS_2", item.redemptionRule(), code);
            assertEquals(2, item.settlementDays(), code);
            int totalPct = item.composition().stream().mapToInt(InvestmentService.AssetCompositionSlice::percent).sum();
            assertEquals(100, totalPct, "Composição deve somar 100% em " + code);
        }
    }
}
