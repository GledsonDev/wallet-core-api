package com.wallet.infrastructure.security;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerResponseContext;
import jakarta.ws.rs.container.ContainerResponseFilter;
import jakarta.ws.rs.ext.Provider;

/**
 * Headers de segurança padrão bancário (OWASP ASVS / BACEN).
 * Evita clickjacking, MIME sniffing e cache de dados financeiros em proxies/navegadores.
 */
@Provider
public class SecurityHeadersFilter implements ContainerResponseFilter {

    @Override
    public void filter(ContainerRequestContext requestContext, ContainerResponseContext responseContext) {
        var headers = responseContext.getHeaders();
        headers.putSingle("X-Content-Type-Options", "nosniff");
        headers.putSingle("X-Frame-Options", "DENY");
        headers.putSingle("Referrer-Policy", "no-referrer");
        headers.putSingle("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
        headers.putSingle("X-Permitted-Cross-Domain-Policies", "none");

        String path = requestContext.getUriInfo().getPath();
        if (path != null && path.contains("api/v1")) {
            headers.putSingle("Cache-Control", "no-store, no-cache, must-revalidate, private");
            headers.putSingle("Pragma", "no-cache");
        }
    }
}
