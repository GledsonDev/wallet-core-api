package com.wallet.modules.profile;

import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.util.Map;

@Path("/api/v1/onboarding")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Onboarding", description = "Abertura completa de conta digital Banco Samsung")
public class CustomerOnboardingController {

    @Inject CustomerProfileService profileService;

    @POST
    @Path("/register")
    @PermitAll
    public Response register(CustomerProfileService.OnboardingRequest req) {
        try {
            var res = profileService.registerFullAccount(req);
            return Response.status(201).entity(res).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
