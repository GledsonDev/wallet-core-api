export interface CardTierVisual {
  tier: string;
  label: string;
  preApprovedLimit: number;
  flexMultiplier: number;
  monthlyInterestRate: number;
  annualFee: number;
  waiverMonthlySpend: number;
  waiverInvestment: number;
  pointsPerUsd: number;
  cashbackRate: number;
  investbackRate: number;
  loungeQuotaAnnual: number | null;
  loungeGuestsPerVisit: number;
  visaBenefits: string[];
}

export function cardGradient(card: {
  tier?: string;
  status?: string;
  external?: boolean;
  issuerName?: string;
}): string {
  if (card.status === 'BLOCKED' || card.status === 'CANCELLED') {
    return 'bg-gradient-to-br from-[#3f3f46] to-[#18181b]';
  }
  if (card.external) {
    const iss = (card.issuerName || '').toLowerCase();
    if (iss.includes('nubank')) return 'bg-gradient-to-br from-[#820AD1] to-[#4c057a]';
    if (iss.includes('itaú') || iss.includes('itau')) return 'bg-gradient-to-br from-[#EC7000] to-[#9a4800]';
    if (iss.includes('inter')) return 'bg-gradient-to-br from-[#FF7A00] to-[#b54700]';
    if (iss.includes('bradesco') || iss.includes('santander')) return 'bg-gradient-to-br from-[#CC092F] to-[#78061c]';
    if (iss.includes('brasil')) return 'bg-gradient-to-br from-[#003DA5] to-[#002266]';
    if (iss.includes('c6')) return 'bg-gradient-to-br from-[#1f2937] to-[#030712]';
    if (iss.includes('caixa')) return 'bg-gradient-to-br from-[#005CA9] to-[#003666]';
    return 'bg-gradient-to-br from-[#334155] to-[#0f172a]';
  }
  switch ((card.tier || '').toUpperCase()) {
    case 'INFINITE_PRIVATE':
      return 'bg-gradient-to-br from-[#09090b] via-[#27272a] to-[#000000]';
    case 'INFINITE':
      return 'bg-gradient-to-br from-[#18181b] via-[#1e293b] to-[#0b1020]';
    case 'SIGNATURE':
      return 'bg-gradient-to-br from-[#0f172a] via-[#1428A0] to-[#091246]';
    case 'GOLD':
      return 'bg-gradient-to-br from-[#a17623] via-[#785719] to-[#44310c]';
    case 'CLASSIC':
      return 'bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a]';
    default:
      return 'bg-gradient-to-br from-[#1428A0] via-[#102080] to-[#0a134f]';
  }
}

export function tierLabel(tier?: string, isExternal?: boolean): string {
  if (isExternal) return 'Externo';
  switch ((tier || '').toUpperCase()) {
    case 'CLASSIC': return 'Classic';
    case 'GOLD': return 'Gold';
    case 'PLATINUM': return 'Platinum';
    case 'SIGNATURE': return 'Signature';
    case 'INFINITE': return 'Infinite';
    case 'INFINITE_PRIVATE': return 'Infinite Private';
    default: return tier || 'Visa';
  }
}

export function minSliderLimit(maxLimit: number): number {
  return maxLimit < 100 ? 50 : 100;
}