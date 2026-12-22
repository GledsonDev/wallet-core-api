package com.wallet.application;

import com.wallet.infrastructure.config.InstitutionConfig;
import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

@Path("/api/v1/institution")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Institution", description = "Metadados institucionais do emissor (Sandbox)")
public class InstitutionController {

    @Inject
    InstitutionConfig config;

    public record InstitutionResponse(
        String appName,
        String legalName,
        String shortName,
        String compeCode,
        String ispb,
        String cnpj,
        String defaultBranch,
        String city,
        String countryCode,
        String pixDomain,
        boolean sandbox,
        String disclaimer
    ) {}

    @GET
    @PermitAll
    @Operation(
        summary = "Dados da instituição emissora",
        description = "Retorna identificação pública do emissor (COMPE, ISPB, CNPJ numérico e status de sandbox)."
    )
    public Response getInstitutionInfo() {
        return Response.ok(new InstitutionResponse(
            config.appName,
            config.legalName,
            config.shortName,
            config.compeCode,
            config.ispb,
            config.cnpj,
            config.defaultBranch,
            config.city,
            config.countryCode,
            config.pixDomain,
            config.sandbox,
            config.disclaimer
        )).build();
    }
}