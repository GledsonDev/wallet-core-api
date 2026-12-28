export interface ViaCepAddress {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  stateCode: string;
}

export async function lookupCep(rawCep: string): Promise<ViaCepAddress | null> {
  const digits = rawCep.replace(/\D/g, '');
  if (digits.length !== 8) return null;

  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.erro) return null;

    return {
      cep: data.cep || `${digits.slice(0, 5)}-${digits.slice(5)}`,
      street: data.logradouro || '',
      neighborhood: data.bairro || '',
      city: data.localidade || '',
      stateCode: (data.uf || '').toUpperCase(),
    };
  } catch {
    return null;
  }
}
