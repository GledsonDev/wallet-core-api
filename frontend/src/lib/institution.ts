export interface InstitutionInfo {
  appName: string;
  legalName: string;
  shortName: string;
  compeCode: string;
  ispb: string;
  cnpj: string;
  defaultBranch: string;
  city: string;
  countryCode: string;
  pixDomain: string;
  sandbox: boolean;
  disclaimer: string;
}

export const DEFAULT_INSTITUTION: InstitutionInfo = {
  appName: 'Samsung Wallet',
  legalName: 'Banco Samsung Brasil S.A.',
  shortName: 'BANCO SAMSUNG BRASIL SA',
  compeCode: '999',
  ispb: '99845900',
  cnpj: '99.845.900/0001-05',
  defaultBranch: '0001',
  city: 'SAO PAULO',
  countryCode: 'BR',
  pixDomain: 'sandbox.pix.samsungwallet.local',
  sandbox: true,
  disclaimer:
    'Ambiente sandbox educacional sem vínculo com Samsung Electronics, Visa, DragonPass ou Banco Central do Brasil. Não insira dados pessoais reais.',
};