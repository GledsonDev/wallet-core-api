package com.wallet.infrastructure.config;

import jakarta.inject.Singleton;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@Singleton
public class InstitutionConfig {

    @ConfigProperty(name = "wallet.institution.app-name", defaultValue = "Samsung Wallet")
    public String appName;

    @ConfigProperty(name = "wallet.institution.legal-name", defaultValue = "Banco Samsung Brasil S.A.")
    public String legalName;

    @ConfigProperty(name = "wallet.institution.short-name", defaultValue = "BANCO SAMSUNG BRASIL SA")
    public String shortName;

    @ConfigProperty(name = "wallet.institution.compe-code", defaultValue = "999")
    public String compeCode;

    @ConfigProperty(name = "wallet.institution.ispb", defaultValue = "99845900")
    public String ispb;

    @ConfigProperty(name = "wallet.institution.cnpj", defaultValue = "99.845.900/0001-05")
    public String cnpj;

    @ConfigProperty(name = "wallet.institution.default-branch", defaultValue = "0001")
    public String defaultBranch;

    @ConfigProperty(name = "wallet.institution.city", defaultValue = "SAO PAULO")
    public String city;

    @ConfigProperty(name = "wallet.institution.country-code", defaultValue = "BR")
    public String countryCode;

    @ConfigProperty(name = "wallet.institution.pix-domain", defaultValue = "sandbox.pix.samsungwallet.local")
    public String pixDomain;

    @ConfigProperty(name = "wallet.institution.sandbox", defaultValue = "true")
    public boolean sandbox;

    @ConfigProperty(
        name = "wallet.institution.disclaimer",
        defaultValue = "Projeto educacional/sandbox sem vínculo com Samsung Electronics, Visa, DragonPass ou Banco Central do Brasil."
    )
    public String disclaimer;

    public String cleanCnpj() {
        return cnpj.replaceAll("\\D", "");
    }
}