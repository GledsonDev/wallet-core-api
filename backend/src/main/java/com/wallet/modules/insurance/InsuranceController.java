package com.wallet.modules.insurance;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/insurances")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Insurance", description = "Seguros Banco Samsung com múltiplos planos, apólice SUSEP, detalhamento e acionamento de sinistro")
public class InsuranceController {

    @Inject JsonWebToken jwt;
    @Inject SecurityTokenService stokenService;

    public record PlanOptionDTO(
        String planCode,
        String policyType,
        String planTier,
        String title,
        BigDecimal monthlyPremium,
        BigDecimal coverageAmount,
        String deductibleInfo,
        int gracePeriodDays,
        String susepProcess,
        String assistancePhone,
        String summary,
        List<String> coverages,
        List<String> exclusions,
        List<String> claimSteps
    ) {}

    public record SubscribeRequest(
        String planCode,
        // Residencial
        String propertyType,
        String occupancyRole,
        String cep,
        String streetAddress,
        String cityState,
        List<String> extraCoverages,
        // Galaxy Care+
        String deviceModel,
        String deviceImei,
        String invoiceValue,
        // Vida
        String beneficiaryName,
        String beneficiaryRelation,
        // Cartão / Pix
        String protectedScope,
        // Step-up
        String password,
        String stoken
    ) {}

    public record OpenClaimRequest(
        String incidentType,
        String incidentDate,
        String description,
        String password,
        String stoken
    ) {}

    private static final List<PlanOptionDTO> PLANS = List.of(
        // === SEGURO RESIDENCIAL (3 planos reais) ===
        new PlanOptionDTO(
            "HOME_ESSENCIAL", "HOME", "ESSENCIAL", "Residencial Essencial (Básico)",
            new BigDecimal("24.90"), new BigDecimal("150000.00"),
            "Isento para incêndio/raio; R$ 250,00 para danos elétricos", 0,
            "15414.606453/2026-10", "0800 999 2424 (Assistência 24h)",
            "Proteção básica obrigatória (incêndio, raio, explosão) + chaveiro e encanador emergencial 24h.",
            List.of("Incêndio, queda de raio, explosão e fumaça (até R$ 150 mil)", "Danos elétricos em eletrodomésticos (até R$ 15 mil)", "Assistência 24h: chaveiro, encanador e eletricista (2 acionamentos/ano)"),
            List.of("Desgaste natural de tubulações ou falta de manutenção", "Imóvel em construção ou desocupado há mais de 60 dias"),
            List.of("Acione pelo app ou 0800 999 2424 em até 48h", "Envie fotos dos danos e comprovante de residência", "Laudo/vistoria digital e pagamento em até 30 dias (norma SUSEP)")
        ),
        new PlanOptionDTO(
            "HOME_PLUS", "HOME", "PLUS", "Residencial Plus (Amplo)",
            new BigDecimal("44.90"), new BigDecimal("350000.00"),
            "10% do prejuízo (mín. R$ 300) em danos elétricos e roubo", 0,
            "15414.606453/2026-10", "0800 999 2424 (Assistência 24h)",
            "Cobertura ampla para casa ou apartamento, incluindo roubo mediante arrombamento, vendaval e quebra de vidros.",
            List.of("Incêndio, raio, explosão e fumaça (até R$ 350 mil)", "Roubo ou furto qualificado mediante arrombamento (até R$ 40 mil)", "Danos elétricos (até R$ 35 mil) + Quebra de vidros e espelhos", "Vendaval, furacão, ciclone e granizo", "Assistência 24h completa + reparo de linha branca (geladeira/lavadora)"),
            List.of("Furto simples sem vestígios de arrombamento", "Joias, dinheiro em espécie e obras de arte não declaradas"),
            List.of("Registre Boletim de Ocorrência em caso de roubo/furto", "Abra o sinistro no app anexando BO e notas fiscais dos bens", "Indenização em conta em até 30 dias após entrega da documentação")
        ),
        new PlanOptionDTO(
            "HOME_COMPLETO", "HOME", "COMPLETO", "Residencial Premium (Total + Home Office)",
            new BigDecimal("79.90"), new BigDecimal("700000.00"),
            "Isento em sinistros estruturais; R$ 250 em eletrônicos", 0,
            "15414.606453/2026-10", "0800 999 2424 (Concierge Residencial 24h)",
            "Cobertura máxima para residência e equipamentos de home office/MEI, perda de aluguel e responsabilidade civil familiar.",
            List.of("Incêndio, raio, explosão e desmoronamento (até R$ 700 mil)", "Roubo/furto qualificado e equipamentos Home Office/MEI (até R$ 80 mil)", "Danos elétricos (até R$ 60 mil) + Alagamento e danos por água", "Perda ou pagamento de aluguel (até 6 meses)", "Responsabilidade civil familiar + Assistência 24h ilimitada + Pet"),
            List.of("Atos ilícitos dolosos do segurado", "Prejuízos decorrentes de obras estruturais sem ART"),
            List.of("Acionamento imediato pelo app ou 0800 999 2424", "Atendimento emergencial no local em até 2h nas capitais", "Liquidação prioritária do sinistro após documentação")
        ),

        // === SAMSUNG CARE+ (3 planos) ===
        new PlanOptionDTO(
            "GALAXY_QUEBRA", "GALAXY_CARE", "ESSENCIAL", "Samsung Care+ Dano Acidental",
            new BigDecimal("29.90"), new BigDecimal("6500.00"),
            "Franquia de 20% sobre o valor do reparo/aparelho", 15,
            "15414.901120/2026-42", "0800 999 2425 (Central Galaxy Care+)",
            "Proteção contra quebra de tela, quedas acidentais e derramamento de líquidos com peças originais Samsung.",
            List.of("Troca de tela e vidro traseiro com peças originais Samsung", "Danos por queda acidental e contato com líquidos", "Atendimento em Centros de Serviço Autorizados Samsung"),
            List.of("Roubo, furto simples ou extravio", "Riscos estéticos superficiais que não afetam o funcionamento"),
            List.of("Informe o IMEI e abra o sinistro no app", "Pague a franquia e leve a uma Autorizada Samsung (ou envio grátis)", "Reparo ou substituição por aparelho equivalente")
        ),
        new PlanOptionDTO(
            "GALAXY_ROUBO", "GALAXY_CARE", "PLUS", "Samsung Care+ Roubo e Furto Qualificado",
            new BigDecimal("49.90"), new BigDecimal("9500.00"),
            "Franquia de 25% do LMI contratado", 30,
            "15414.901120/2026-42", "0800 999 2425 (Central Galaxy Care+)",
            "Cobertura contra roubo e furto qualificado mediante arrombamento ou ameaça em todo o território nacional.",
            List.of("Roubo mediante violência ou grave ameaça", "Furto qualificado com vestígio de arrombamento", "Cobertura nacional e viagens internacionais de até 60 dias"),
            List.of("Furto simples (esquecimento ou desaparecimento sem vestígio)", "Perda ou extravio"),
            List.of("Bloqueie o IMEI na operadora/Celular Seguro e faça Boletim de Ocorrência", "Anexe o BO e a Nota Fiscal no acionamento pelo app", "Envio de novo aparelho ou reembolso após franquia")
        ),
        new PlanOptionDTO(
            "GALAXY_COMPLETO", "GALAXY_CARE", "COMPLETO", "Samsung Care+ Completo (Roubo + Furto + Quebra)",
            new BigDecimal("69.90"), new BigDecimal("12000.00"),
            "Franquia de 20% (reparo) / 25% (roubo/furto)", 30,
            "15414.901120/2026-42", "0800 999 2425 (Central Galaxy Care+)",
            "Proteção total para Galaxy S, Z Fold/Flip e Tab contra roubo, furto qualificado, quebra de tela e líquidos.",
            List.of("Roubo e furto qualificado (até R$ 12 mil)", "Quebra acidental de tela, quedas e oxidação por líquidos", "Substituição expressa ou reparo oficial Samsung"),
            List.of("Furto simples ou esquecimento", "Modificações não autorizadas de hardware"),
            List.of("Acione pelo app com IMEI, nota fiscal e BO (em caso de roubo)", "Acompanhe o status do protocolo pelo aplicativo", "Liquidação em até 15 dias úteis")
        ),

        // === SEGURO DE VIDA (3 planos) ===
        new PlanOptionDTO(
            "LIFE_ESSENCIAL", "LIFE", "ESSENCIAL", "Vida Tranquila Essencial",
            new BigDecimal("19.90"), new BigDecimal("100000.00"),
            "Sem franquia", 90,
            "15414.618200/2026-88", "0800 999 2426 (Apoio à Família 24h)",
            "Proteção financeira essencial para seus beneficiários com assistência funeral individual inclusa.",
            List.of("Morte natural ou acidental (R$ 100 mil aos beneficiários)", "Invalidez permanente total por acidente (R$ 100 mil)", "Assistência funeral individual 24h (até R$ 8 mil)"),
            List.of("Doenças preexistentes não declaradas", "Suicídio nos primeiros 24 meses (art. 798 Código Civil)"),
            List.of("Beneficiários acionam pelo 0800 999 2426 ou app", "Envio de certidão/laudo e documentos dos beneficiários", "Pagamento isento de IR e fora de inventário em até 30 dias")
        ),
        new PlanOptionDTO(
            "LIFE_FAMILIA", "LIFE", "PLUS", "Vida Família & Doenças Graves",
            new BigDecimal("49.90"), new BigDecimal("250000.00"),
            "Sem franquia", 90,
            "15414.618200/2026-88", "0800 999 2426 (Apoio à Família 24h)",
            "Cobertura em vida para diagnóstico de doenças graves, diária por internação e proteção familiar ampliada.",
            List.of("Morte natural ou acidental (R$ 250 mil)", "Diagnóstico de doenças graves em vida (R$ 50 mil)", "Diária por internação hospitalar (R$ 300/dia)", "Assistência funeral familiar + Telemedicina 24h"),
            List.of("Doenças preexistentes não informadas na contratação", "Esportes radicais sem cobertura específica"),
            List.of("Comunique o sinistro pelo app ou 0800 999 2426", "Envie laudo médico/hospitalar digitalizado", "Crédito direto em conta sem tributação de IR")
        ),
        new PlanOptionDTO(
            "LIFE_EXECUTIVO", "LIFE", "COMPLETO", "Vida Private Sucessão",
            new BigDecimal("99.90"), new BigDecimal("500000.00"),
            "Sem franquia", 90,
            "15414.618200/2026-88", "0800 999 2426 (Atendimento Private 24h)",
            "Proteção patrimonial e sucessória de alto capital com cobertura em vida e assistência internacional.",
            List.of("Morte natural ou acidental (R$ 500 mil)", "Invalidez permanente total ou parcial por acidente (R$ 500 mil)", "Doenças graves em vida (R$ 120 mil)", "Assistência funeral familiar completa + segunda opinião médica internacional"),
            List.of("Doenças preexistentes omitidas", "Carência de 90 dias para morte natural (zero para acidentes)"),
            List.of("Acionamento dedicado 24h via app ou 0800 999 2426", "Acompanhamento individualizado com analista", "Indenização fora de inventário em até 15 dias úteis")
        ),

        // === SEGURO CARTÃO & PIX PROTEGIDO (3 planos) ===
        new PlanOptionDTO(
            "CARD_ESSENCIAL", "CARD_PROTECTION", "ESSENCIAL", "Conta & Cartão Protegido Essencial",
            new BigDecimal("14.90"), new BigDecimal("15000.00"),
            "Sem franquia", 1,
            "15414.629011/2026-05", "0800 999 2427 (Emergência Pix & Cartão 24h)",
            "Reembolso de compras, saques e Pix realizados sob coação, perda ou roubo do cartão ou celular.",
            List.of("Transações Pix e compras sob coação ou sequestro (até R$ 15 mil)", "Perda, roubo ou furto do cartão físico (até 72h antes do aviso)", "Bolsa/mochila protegida (até R$ 1.500 em pertences)"),
            List.of("Empréstimo voluntário de cartão ou senha a terceiros", "Fraudes cometidas por parentes residentes no mesmo imóvel"),
            List.of("Bloqueie os cartões no app e registre Boletim de Ocorrência", "Abra o sinistro informando data/hora e transações afetadas", "Análise rápida e reembolso em conta")
        ),
        new PlanOptionDTO(
            "CARD_PLUS", "CARD_PROTECTION", "PLUS", "Conta & Cartão Super Protegido",
            new BigDecimal("27.90"), new BigDecimal("40000.00"),
            "Sem franquia", 1,
            "15414.629011/2026-05", "0800 999 2427 (Emergência Pix & Cartão 24h)",
            "Cobertura estendida para Pix, TED, empréstimos contratados sob coação e compras indevidas em todos os bancos da carteira.",
            List.of("Pix, TED e compras sob coação (até R$ 40 mil)", "Contratação forçada de empréstimos sob ameaça", "Cartões do Banco Samsung e cartões de outros bancos cadastrados", "Bolsa protegida (até R$ 3.500)"),
            List.of("Transferências voluntárias em golpes de engenharia social sem coação física", "Negligência comprovada na guarda de credenciais"),
            List.of("Abra contestação MED e registre Boletim de Ocorrência", "Envie protocolo MED + BO no acionamento do sinistro", "Reembolso em até 15 dias após validação")
        ),
        new PlanOptionDTO(
            "CARD_TOTAL", "CARD_PROTECTION", "COMPLETO", "Proteção Patrimonial Digital Total",
            new BigDecimal("49.90"), new BigDecimal("100000.00"),
            "Sem franquia", 1,
            "15414.629011/2026-05", "0800 999 2427 (Emergência Digital 24h)",
            "Cobertura máxima para movimentações sob coação, invasão de conta, roubo de dispositivo e assistência jurídica.",
            List.of("Pix, TED, investimentos resgatados e cartões sob coação (até R$ 100 mil)", "Proteção de compras online e garantia estendida complementar", "Bolsa e eletrônicos portáteis protegidos (até R$ 8 mil)", "Monitoramento de CPF e assistência jurídica emergencial"),
            List.of("Compartilhamento voluntário de senha/SToken", "Prejuízos fora do período de vigência"),
            List.of("Acione a central 24h e bloqueie o acesso no app", "Anexe BO e extrato das transações contestadas", "Liquidação prioritária com suporte jurídico")
        )
    );

    @GET
    @RolesAllowed("USER")
    public Response list() {
        UUID accountId = UUID.fromString(jwt.getName());
        List<InsurancePolicy> policies = InsurancePolicy.find("accountId = ?1 order by createdAt desc", accountId).list();
        List<InsuranceClaim> claims = InsuranceClaim.find("accountId = ?1 order by createdAt desc", accountId).list();
        return Response.ok(Map.of("policies", policies, "plans", PLANS, "claims", claims)).build();
    }

    @POST
    @Transactional
    @RolesAllowed("USER")
    public Response subscribe(SubscribeRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.planCode() == null) {
                return Response.status(400).entity(Map.of("message", "Selecione um plano de seguro.")).build();
            }
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            PlanOptionDTO plan = PLANS.stream()
                .filter(p -> p.planCode().equalsIgnoreCase(req.planCode()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Plano de seguro inválido."));

            String insuredSummary;
            switch (plan.policyType()) {
                case "HOME" -> {
                    if (req.cep() == null || req.cep().replaceAll("\\D", "").length() < 8
                        || req.streetAddress() == null || req.streetAddress().isBlank()
                        || req.cityState() == null || req.cityState().isBlank()) {
                        throw new IllegalArgumentException("Para o Seguro Residencial, informe CEP (8 dígitos), endereço completo e cidade/UF do imóvel segurado.");
                    }
                    String prop = (req.propertyType() != null && !req.propertyType().isBlank()) ? req.propertyType() : "Residência";
                    String role = (req.occupancyRole() != null && !req.occupancyRole().isBlank()) ? req.occupancyRole() : "Proprietário";
                    String extras = (req.extraCoverages() != null && !req.extraCoverages().isEmpty())
                        ? " · Adicionais: " + String.join(", ", req.extraCoverages()) : "";
                    insuredSummary = prop + " (" + role + ") · " + req.streetAddress().trim()
                        + " · " + req.cityState().trim() + " · CEP " + req.cep().trim() + extras;
                }
                case "GALAXY_CARE" -> {
                    String imeiClean = req.deviceImei() == null ? "" : req.deviceImei().replaceAll("\\D", "");
                    if (req.deviceModel() == null || req.deviceModel().isBlank() || imeiClean.length() != 15) {
                        throw new IllegalArgumentException("Para o Samsung Care+, informe o modelo do aparelho Galaxy e o IMEI válido de 15 dígitos.");
                    }
                    insuredSummary = "Aparelho: " + req.deviceModel().trim() + " · IMEI: " + imeiClean
                        + (req.invoiceValue() != null && !req.invoiceValue().isBlank() ? " · NF: R$ " + req.invoiceValue().trim() : "");
                }
                case "LIFE" -> {
                    if (req.beneficiaryName() == null || req.beneficiaryName().isBlank()) {
                        throw new IllegalArgumentException("Para o Seguro de Vida, informe o nome do beneficiário principal.");
                    }
                    String rel = (req.beneficiaryRelation() != null && !req.beneficiaryRelation().isBlank()) ? req.beneficiaryRelation().trim() : "Herdeiro legal";
                    insuredSummary = "Beneficiário principal (100%): " + req.beneficiaryName().trim() + " (" + rel + ")";
                }
                default -> {
                    String scope = (req.protectedScope() != null && !req.protectedScope().isBlank())
                        ? req.protectedScope().trim() : "Conta corrente, Pix e todos os cartões ativos";
                    insuredSummary = "Escopo protegido: " + scope;
                }
            }

            Account acc = Account.findById(accountId);
            if (acc == null || acc.balance.compareTo(plan.monthlyPremium()) < 0) {
                throw new IllegalArgumentException("Saldo em conta insuficiente para a 1ª parcela do seguro (R$ " + plan.monthlyPremium() + ").");
            }

            acc.balance = acc.balance.subtract(plan.monthlyPremium());
            acc.persist();

            LocalDate today = LocalDate.now();
            String apoliceNum = "APOL-999-" + today.getYear() + "-" + String.format("%06d", Math.abs(UUID.randomUUID().hashCode()) % 1_000_000);

            InsurancePolicy policy = new InsurancePolicy();
            policy.accountId = accountId;
            policy.policyType = plan.policyType();
            policy.planTier = plan.planTier();
            policy.policyNumber = apoliceNum;
            policy.susepProcess = plan.susepProcess();
            policy.title = plan.title();
            policy.monthlyPremium = plan.monthlyPremium();
            policy.coverageAmount = plan.coverageAmount();
            policy.deductibleInfo = plan.deductibleInfo();
            policy.gracePeriodDays = plan.gracePeriodDays();
            policy.insuredSummary = insuredSummary.substring(0, Math.min(insuredSummary.length(), 300));
            policy.coveragesText = String.join(" | ", plan.coverages());
            policy.assistancePhone = plan.assistancePhone();
            policy.startDate = today;
            policy.endDate = today.plusYears(1);
            policy.status = "ACTIVE";
            policy.persist();

            Transaction tx = new Transaction(accountId, plan.monthlyPremium(), "DEBIT", "INS-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = "Contratação Seguro · " + plan.title() + " · Apólice " + apoliceNum;
            tx.persist();

            new AuditLog(accountId, "INSURANCE_CONTRACTED", apoliceNum + " | " + plan.planCode() + " | R$ " + plan.monthlyPremium() + "/mês").persist();
            return Response.status(201).entity(policy).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{policyId}/claims")
    @Transactional
    @RolesAllowed("USER")
    public Response openClaim(@PathParam("policyId") UUID policyId, OpenClaimRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.incidentType() == null || req.incidentType().isBlank() || req.description() == null || req.description().isBlank()) {
                return Response.status(400).entity(Map.of("message", "Informe o tipo de ocorrência e a descrição do sinistro.")).build();
            }
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            InsurancePolicy policy = InsurancePolicy.findById(policyId);
            if (policy == null || !policy.accountId.equals(accountId) || !"ACTIVE".equals(policy.status)) {
                throw new IllegalArgumentException("Apólice não encontrada ou inativa.");
            }

            String docs = switch (policy.policyType) {
                case "HOME" -> "RG/CPF, Comprovante de residência, Fotos/vídeos dos danos, Orçamento de reparo e BO (se roubo/furto).";
                case "GALAXY_CARE" -> "RG/CPF, Nota Fiscal com IMEI, Boletim de Ocorrência (roubo/furto) ou laudo técnico (quebra).";
                case "LIFE" -> "Documentos do segurado e beneficiários, Certidão ou Laudo Médico detalhado.";
                default -> "Boletim de Ocorrência, protocolo MED (se Pix) e extrato das transações ocorridas sob coação.";
            };

            InsuranceClaim claim = new InsuranceClaim();
            claim.accountId = accountId;
            claim.policyId = policy.id;
            claim.policyNumber = policy.policyNumber;
            claim.protocolNumber = "SIN-999-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
            claim.incidentType = req.incidentType().trim();
            claim.incidentDate = (req.incidentDate() != null && req.incidentDate().matches("\\d{4}-\\d{2}-\\d{2}"))
                ? LocalDate.parse(req.incidentDate()) : LocalDate.now();
            claim.description = req.description().trim();
            claim.requiredDocuments = docs;
            claim.status = "IN_ANALYSIS";
            claim.persist();

            new AuditLog(accountId, "INSURANCE_CLAIM_OPENED", claim.protocolNumber + " | Apólice " + policy.policyNumber + " | " + claim.incidentType).persist();
            return Response.status(201).entity(claim).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @DELETE
    @Path("/{policyId}")
    @Transactional
    @RolesAllowed("USER")
    public Response cancel(@PathParam("policyId") UUID policyId) {
        UUID accountId = UUID.fromString(jwt.getName());
        InsurancePolicy p = InsurancePolicy.findById(policyId);
        if (p == null || !p.accountId.equals(accountId)) return Response.status(404).build();
        p.status = "CANCELLED";
        p.persist();
        new AuditLog(accountId, "INSURANCE_CANCELLED", p.policyNumber != null ? p.policyNumber : p.policyType).persist();
        return Response.noContent().build();
    }
}
