package com.wallet.modules.profile;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.util.Map;
import java.util.UUID;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/profile")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Customer Profile", description = "Dados cadastrais completos, patrimônio, autorizações SCR/SICOR, dispositivos e senhas")
public class CustomerProfileController {

    @Inject JsonWebToken jwt;
    @Inject CustomerProfileService profileService;

    public record RevokeDeviceRequest(String password, String stoken) {}

    @GET
    @RolesAllowed("USER")
    public Response getProfile() {
        return Response.ok(profileService.getFullProfile(UUID.fromString(jwt.getName()))).build();
    }

    @PUT
    @RolesAllowed("USER")
    public Response updateProfile(CustomerProfileService.UpdateProfileRequest req) {
        try {
            return Response.ok(profileService.updateProfile(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/assets")
    @RolesAllowed("USER")
    public Response addAsset(CustomerProfileService.AddAssetRequest req) {
        try {
            return Response.status(201).entity(profileService.addAsset(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @DELETE
    @Path("/assets/{assetId}")
    @RolesAllowed("USER")
    public Response deleteAsset(@PathParam("assetId") UUID assetId) {
        try {
            profileService.deleteAsset(UUID.fromString(jwt.getName()), assetId);
            return Response.noContent().build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PUT
    @Path("/authorizations")
    @RolesAllowed("USER")
    public Response updateAuthorizations(CustomerProfileService.AuthorizationUpdateRequest req) {
        try {
            return Response.ok(profileService.updateAuthorizations(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/devices/heartbeat")
    @RolesAllowed("USER")
    public Response registerDevice(CustomerProfileService.RegisterDeviceRequest req) {
        try {
            return Response.ok(profileService.registerOrTouchDevice(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/devices/{deviceId}/revoke")
    @RolesAllowed("USER")
    public Response revokeDevice(@PathParam("deviceId") UUID deviceId, RevokeDeviceRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme senha e SToken.")).build();
            return Response.ok(profileService.revokeDevice(UUID.fromString(jwt.getName()), deviceId, req.password(), req.stoken())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PUT
    @Path("/passwords/internet")
    @RolesAllowed("USER")
    public Response changeInternetPassword(CustomerProfileService.ChangeInternetPasswordRequest req) {
        try {
            return Response.ok(profileService.changeInternetPassword(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PUT
    @Path("/passwords/transaction")
    @RolesAllowed("USER")
    public Response changeTransactionPassword(CustomerProfileService.ChangeTransactionPasswordRequest req) {
        try {
            return Response.ok(profileService.changeTransactionPassword(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PUT
    @Path("/passwords/card")
    @RolesAllowed("USER")
    public Response changeCardPin(CustomerProfileService.ChangeCardPinRequest req) {
        try {
            return Response.ok(profileService.changeCardPin(UUID.fromString(jwt.getName()), req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
