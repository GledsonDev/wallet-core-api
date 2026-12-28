'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  MapPin,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { lookupCep } from '@/lib/viacep';
import { evaluateInternetPassword, evaluateNumericPin } from '@/lib/passwordRules';

interface OnboardingSuccess {
  accountId: string;
  ownerName: string;
  bankCode: string;
  bankName: string;
  branchNumber: string;
  accountNumber: string;
  message: string;
}

const EDUCATION_OPTIONS = [
  'Ensino Fundamental Completo',
  'Ensino Médio Incompleto',
  'Ensino Médio Completo',
  'Ensino Técnico',
  'Ensino Superior Incompleto',
  'Ensino Superior Completo',
  'Pós-graduação / MBA',
  'Mestrado / Doutorado',
];

const UF_OPTIONS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

function maskCpfInput(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function maskPhoneInput(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function maskCepInput(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function detectClientDevice() {
  if (typeof window === 'undefined') {
    return {
      deviceFingerprint: 'web-client',
      deviceName: 'Navegador Web',
      browser: 'Navegador',
      operatingSystem: 'Desktop',
      deviceType: 'DESKTOP',
    };
  }
  const ua = navigator.userAgent || '';
  let fp = localStorage.getItem('sw_device_fp');
  if (!fp) {
    fp = `dev-${crypto.randomUUID()}`;
    localStorage.setItem('sw_device_fp', fp);
  }
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
    ? 'macOS'
    : ua.includes('Android')
    ? 'Android'
    : ua.includes('iPhone') || ua.includes('iPad')
    ? 'iOS'
    : ua.includes('Linux')
    ? 'Linux'
    : 'Sistema Web';
  const browser = ua.includes('Edg/')
    ? 'Microsoft Edge'
    : ua.includes('Chrome/')
    ? 'Google Chrome'
    : ua.includes('Firefox/')
    ? 'Mozilla Firefox'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'Navegador';
  return {
    deviceFingerprint: fp,
    deviceName: `${browser} em ${os}`,
    browser,
    operatingSystem: os,
    deviceType: isMobile ? 'MOBILE' : 'DESKTOP',
  };
}

export default function RegisterPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<OnboardingSuccess | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);

  // Etapa 1: Dados Pessoais
  const [ownerName, setOwnerName] = useState('');
  const [cpf, setCpf] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('Solteiro(a)');

  // Etapa 2: Endereço, Profissão, Renda, Escolaridade e Patrimônio
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [addressNumber, setAddressNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('SP');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState('');
  const [occupation, setOccupation] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [educationLevel, setEducationLevel] = useState('Ensino Superior Completo');
  const [hasInitialAsset, setHasInitialAsset] = useState(false);
  const [assetType, setAssetType] = useState('VEHICLE');
  const [assetDescription, setAssetDescription] = useState('');
  const [assetValue, setAssetValue] = useState('');

  // Etapa 3: Senhas e Autorizações SCR / SICOR
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [txPassword, setTxPassword] = useState('');
  const [confirmTxPassword, setConfirmTxPassword] = useState('');
  const [scrAuthorized, setScrAuthorized] = useState(true);
  const [sicorAuthorized, setSicorAuthorized] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  async function handleCepChange(raw: string) {
    const masked = maskCepInput(raw);
    setCep(masked);
    setCepFeedback('');
    const digits = masked.replace(/\D/g, '');
    if (digits.length === 8) {
      setCepLoading(true);
      const addr = await lookupCep(digits);
      setCepLoading(false);
      if (addr) {
        if (addr.street) setStreet(addr.street);
        if (addr.neighborhood) setNeighborhood(addr.neighborhood);
        if (addr.city) setCity(addr.city);
        if (addr.stateCode) setStateCode(addr.stateCode);
        setCepFeedback('Endereço preenchido automaticamente pelo CEP.');
      } else {
        setCepFeedback('CEP não encontrado — você pode preencher o endereço manualmente.');
      }
    }
  }

  function validateStep1(): boolean {
    setError('');
    if (ownerName.trim().split(/\s+/).length < 2) {
      setError('Informe seu nome completo (nome e sobrenome).');
      return false;
    }
    if (cpf.replace(/\D/g, '').length !== 11) {
      setError('Informe um CPF válido com 11 dígitos.');
      return false;
    }
    if (!birthDate) {
      setError('Informe sua data de nascimento.');
      return false;
    }
    const birth = new Date(`${birthDate}T12:00:00`);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    if (age < 18) {
      setError('A abertura de conta digital está disponível para maiores de 18 anos.');
      return false;
    }
    if (!email.includes('@')) {
      setError('Informe um e-mail válido.');
      return false;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Informe um telefone celular válido com DDD.');
      return false;
    }
    return true;
  }

  function validateStep2(): boolean {
    setError('');
    if (cep.replace(/\D/g, '').length !== 8 || !street.trim() || !addressNumber.trim() || !city.trim()) {
      setError('Preencha CEP, logradouro, número e cidade do seu endereço residencial.');
      return false;
    }
    if (!occupation.trim()) {
      setError('Informe sua profissão ou ocupação atual.');
      return false;
    }
    const inc = Number(monthlyIncome.replace(',', '.'));
    if (!Number.isFinite(inc) || inc < 0) {
      setError('Informe sua renda mensal bruta.');
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const inetChecks = evaluateInternetPassword(password, { ownerName, cpf, birthDate });
    const failedInet = inetChecks.find((c) => !c.ok);
    if (failedInet) {
      setError(`Senha de acesso inválida: ${failedInet.label}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('A confirmação da senha de acesso não confere.');
      return;
    }
    const txChecks = evaluateNumericPin(txPassword, 6, { cpf, birthDate });
    const failedTx = txChecks.find((c) => !c.ok);
    if (failedTx) {
      setError(`Senha de transações inválida: ${failedTx.label}.`);
      return;
    }
    if (txPassword !== confirmTxPassword) {
      setError('A confirmação da senha de transações não confere.');
      return;
    }
    if (!acceptTerms) {
      setError('Confirme que leu e concorda com os termos de abertura de conta.');
      return;
    }

    setBusy(true);
    try {
      const dev = detectClientDevice();
      const res = await api.post<OnboardingSuccess>('/onboarding/register', {
        ownerName: ownerName.trim(),
        cpf: cpf.replace(/\D/g, ''),
        birthDate,
        email: email.trim(),
        phone: phone.trim(),
        maritalStatus,
        cep: cep.trim(),
        street: street.trim(),
        addressNumber: addressNumber.trim(),
        complement: complement.trim() || null,
        neighborhood: neighborhood.trim() || null,
        city: city.trim(),
        stateCode,
        occupation: occupation.trim(),
        monthlyIncome: Number(monthlyIncome.replace(',', '.')) || 0,
        educationLevel,
        initialAssetType: hasInitialAsset ? assetType : null,
        initialAssetDescription: hasInitialAsset ? assetDescription.trim() : null,
        initialAssetValue: hasInitialAsset && assetValue ? Number(assetValue.replace(',', '.')) : null,
        scrAuthorized,
        sicorAuthorized,
        password,
        transactionPassword: txPassword.replace(/\D/g, ''),
        ...dev,
      });
      setCreated(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Não foi possível concluir a abertura da sua conta.');
    } finally {
      setBusy(false);
    }
  }

  // TELA CELEBRATÓRIA COM AGÊNCIA E CONTA CRIADAS
  if (created) {
    const bankCopyText = `${created.bankCode} - ${created.bankName} | Agência: ${created.branchNumber} | Conta: ${created.accountNumber} | Titular: ${created.ownerName}`;
    return (
      <div className="w-full flex items-center justify-center sw-fade-in">
        <div className="samsung-card sw-pop-in w-full max-w-xl p-8 space-y-6 text-center">
          <div className="w-16 h-16 rounded-full bg-(--sw-success-bg) text-(--sw-success) mx-auto flex items-center justify-center">
            <CheckCircle2 size={34} />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11.5px] font-bold uppercase tracking-wider text-(--sw-blue)">
              Boas-vindas ao Banco Samsung
            </p>
            <h1 className="text-[26px] font-extrabold tracking-tight text-(--sw-text)">
              Sua conta está aberta, {created.ownerName.split(/\s+/)[0]}!
            </h1>
            <p className="text-[13px] text-(--sw-text-secondary)">
              Guarde os dados da sua nova conta digital. Eles também ficam sempre disponíveis em <strong>Dados Cadastrais</strong>.
            </p>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#0F1E54] via-[#1428A0] to-[#0072DE] text-white p-6 text-left space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <SamsungLogo variant="white" className="h-3.5 w-auto" />
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15">
                Conta Corrente Digital
              </span>
            </div>

            <div className="space-y-0.5">
              <p className="text-[10.5px] uppercase tracking-wider text-white/70">Instituição</p>
              <p className="text-[14px] font-bold">{created.bankCode} - {created.bankName}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/15">
              <div>
                <p className="text-[10.5px] uppercase tracking-wider text-white/70">Agência</p>
                <p className="font-mono text-[24px] font-extrabold tracking-wider tabular-nums">
                  {created.branchNumber}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] uppercase tracking-wider text-white/70">Conta com dígito</p>
                <p className="font-mono text-[24px] font-extrabold tracking-wider tabular-nums">
                  {created.accountNumber}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/15 text-[12px]">
              <span className="truncate font-semibold">{created.ownerName}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(bankCopyText);
                  setCopiedBank(true);
                  setTimeout(() => setCopiedBank(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-[#111827] text-[11px] font-bold cursor-pointer shrink-0"
              >
                {copiedBank ? <Check size={13} /> : <Copy size={13} />}
                {copiedBank ? 'Copiado!' : 'Copiar dados'}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              href="/login"
              className="flex-1 samsung-btn-blue py-3.5 text-[14px] font-semibold inline-flex items-center justify-center gap-2"
            >
              Entrar na minha conta <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex items-center justify-center sw-fade-in">
      <div className="samsung-card sw-card-enter w-full max-w-2xl p-6 sm:p-9 space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SamsungLogo className="h-3.5 w-auto" />
              <span className="h-4 w-px bg-(--sw-border)" />
              <span className="text-[14px] font-bold text-(--sw-text)">Wallet</span>
            </div>
            <h1 className="text-[24px] font-bold tracking-tight text-(--sw-text)">
              Abra sua conta no Banco Samsung
            </h1>
            <p className="text-[12.5px] text-(--sw-text-secondary)">
              Preencha seus dados cadastrais completos para liberar sua conta digital, Pix e cartões Visa.
            </p>
          </div>
          <Link href="/login" className="text-[12.5px] font-semibold text-(--sw-blue) hover:underline shrink-0 self-start">
            Já tenho conta
          </Link>
        </header>

        {/* Indicador de Etapas One UI */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: 1, label: 'Dados pessoais', icon: User },
            { n: 2, label: 'Endereço e renda', icon: MapPin },
            { n: 3, label: 'Senhas e termos', icon: KeyRound },
          ].map(({ n, label, icon: Icon }) => (
            <div
              key={n}
              className={`rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-[12px] font-semibold transition-all ${
                step === n
                  ? 'bg-(--sw-blue-soft) text-(--sw-blue) border border-(--sw-blue)/30'
                  : step > n
                  ? 'bg-(--sw-success-bg) text-(--sw-success)'
                  : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'
              }`}
            >
              {step > n ? <Check size={14} /> : <Icon size={14} />}
              <span className="truncate">{n}. {label}</span>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl sw-alert-danger text-[12.5px] flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" /> <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 1 && (
            <div className="space-y-3.5 sw-fade-in">
              <div>
                <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Nome completo</label>
                <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Como consta no seu documento" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">CPF</label>
                  <input type="text" required value={cpf} onChange={(e) => setCpf(maskCpfInput(e.target.value))} placeholder="000.000.000-00" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px] font-mono" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Data de nascimento</label>
                  <input type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">E-mail</label>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Celular com DDD</label>
                  <input type="text" required value={phone} onChange={(e) => setPhone(maskPhoneInput(e.target.value))} placeholder="(11) 99999-0000" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px] font-mono" />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Estado civil</label>
                <select value={maritalStatus} onChange={(e) => setMaritalStatus(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  <option value="Solteiro(a)">Solteiro(a)</option>
                  <option value="Casado(a)">Casado(a)</option>
                  <option value="União Estável">União Estável</option>
                  <option value="Divorciado(a)">Divorciado(a)</option>
                  <option value="Viúvo(a)">Viúvo(a)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => { if (validateStep1()) setStep(2); }}
                className="w-full samsung-btn-blue py-3.5 text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Continuar para endereço e perfil <ArrowRight size={15} />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 sw-fade-in">
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
                <p className="text-[12px] font-bold text-(--sw-text)">Endereço residencial</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <input type="text" required value={cep} onChange={(e) => handleCepChange(e.target.value)} placeholder="CEP (01310-100)" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono" />
                    {cepLoading && <p className="text-[10.5px] text-(--sw-blue) font-semibold">Buscando endereço...</p>}
                    {!cepLoading && cepFeedback && <p className="text-[10.5px] text-(--sw-text-muted)">{cepFeedback}</p>}
                  </div>
                  <input type="text" required value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Logradouro / Rua" className="sm:col-span-2 sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input type="text" required value={addressNumber} onChange={(e) => setAddressNumber(e.target.value)} placeholder="Número" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  <input type="text" value={complement} onChange={(e) => setComplement(e.target.value)} placeholder="Complemento" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  <input type="text" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="Bairro" className="col-span-2 sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Cidade" className="col-span-2 sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="sw-input rounded-2xl px-3 py-2.5 text-[13px]">
                    {UF_OPTIONS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
                <p className="text-[12px] font-bold text-(--sw-text)">Dados profissionais, renda e escolaridade</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input type="text" required value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="Profissão / Ocupação" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  <input type="number" step="0.01" min="0" required value={monthlyIncome} onChange={(e) => setMonthlyIncome(e.target.value)} placeholder="Renda mensal bruta (R$)" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-bold tabular-nums" />
                </div>
                <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                  {EDUCATION_OPTIONS.map((ed) => <option key={ed} value={ed}>{ed}</option>)}
                </select>

                <label className="flex items-center gap-2 text-[12px] text-(--sw-text) cursor-pointer pt-1">
                  <input type="checkbox" checked={hasInitialAsset} onChange={(e) => setHasInitialAsset(e.target.checked)} />
                  <span>Desejo declarar um bem patrimonial agora (imóvel, veículo ou outro)</span>
                </label>

                {hasInitialAsset && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <select value={assetType} onChange={(e) => setAssetType(e.target.value)} className="sw-input rounded-2xl px-3 py-2 text-[12.5px]">
                      <option value="REAL_ESTATE">Imóvel</option>
                      <option value="VEHICLE">Veículo</option>
                      <option value="FINANCIAL">Aplicações</option>
                      <option value="COMPANY">Empresa</option>
                      <option value="OTHER">Outro bem</option>
                    </select>
                    <input type="text" value={assetDescription} onChange={(e) => setAssetDescription(e.target.value)} placeholder="Descrição do bem" className="sw-input rounded-2xl px-3 py-2 text-[12.5px]" />
                    <input type="number" step="100" min="0" value={assetValue} onChange={(e) => setAssetValue(e.target.value)} placeholder="Valor est. (R$)" className="sw-input rounded-2xl px-3 py-2 text-[12.5px] tabular-nums" />
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(1)} className="samsung-btn-outline px-5 py-3 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <ArrowLeft size={15} /> Voltar
                </button>
                <button
                  type="button"
                  onClick={() => { if (validateStep2()) setStep(3); }}
                  className="flex-1 samsung-btn-blue py-3 text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Continuar para senhas e autorizações <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 sw-fade-in">
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
                <p className="text-[12px] font-bold text-(--sw-text)">Defina suas senhas de segurança</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Senha do Internet Banking (mín. 8)</label>
                    <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Confirmar senha de acesso</label>
                    <input type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] pt-0.5">
                  {evaluateInternetPassword(password, { ownerName, cpf, birthDate }).map((chk) => (
                    <li key={chk.id} className={`flex items-center gap-1.5 ${chk.ok ? 'text-(--sw-success) font-semibold' : 'text-(--sw-text-muted)'}`}>
                      <Check size={12} className={chk.ok ? 'opacity-100' : 'opacity-30'} />
                      <span>{chk.label}</span>
                    </li>
                  ))}
                </ul>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-(--sw-border)">
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Senha de transações (6 dígitos)</label>
                    <input type="password" inputMode="numeric" required maxLength={6} value={txPassword} onChange={(e) => setTxPassword(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono tracking-widest" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Confirmar senha de transações</label>
                    <input type="password" inputMode="numeric" required maxLength={6} value={confirmTxPassword} onChange={(e) => setConfirmTxPassword(e.target.value.replace(/\D/g, ''))} placeholder="••••••" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono tracking-widest" />
                  </div>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                  {evaluateNumericPin(txPassword, 6, { cpf, birthDate }).map((chk) => (
                    <li key={chk.id} className={`flex items-center gap-1.5 ${chk.ok ? 'text-(--sw-success) font-semibold' : 'text-(--sw-text-muted)'}`}>
                      <Check size={12} className={chk.ok ? 'opacity-100' : 'opacity-30'} />
                      <span>{chk.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-(--sw-border) p-4 space-y-3 text-[12px]">
                <p className="font-bold text-(--sw-text) inline-flex items-center gap-1.5">
                  <Building2 size={15} className="text-(--sw-blue)" /> Autorizações de consulta ao Banco Central
                </p>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={scrAuthorized} onChange={(e) => setScrAuthorized(e.target.checked)} className="mt-0.5" />
                  <span className="text-(--sw-text-secondary)">
                    <strong className="text-(--sw-text)">SCR (Sistema de Informações de Crédito):</strong> autorizo o Banco Samsung a consultar minhas operações de crédito no SCR do Banco Central para análise de limites e produtos.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={sicorAuthorized} onChange={(e) => setSicorAuthorized(e.target.checked)} className="mt-0.5" />
                  <span className="text-(--sw-text-secondary)">
                    <strong className="text-(--sw-text)">SICOR (Crédito Rural e Proagro):</strong> autorizo a consulta de eventuais operações registradas no SICOR do Banco Central.
                  </span>
                </label>
              </div>

              <label className="flex items-start gap-2.5 text-[12px] text-(--sw-text) cursor-pointer">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-0.5" />
                <span>
                  Declaro que as informações são verdadeiras e aceito as{' '}
                  <Link href="/termos" target="_blank" className="text-(--sw-blue) font-semibold hover:underline">
                    Condições Gerais de Abertura de Conta Digital
                  </Link>{' '}
                  e a{' '}
                  <Link href="/privacidade" target="_blank" className="text-(--sw-blue) font-semibold hover:underline">
                    Política de Privacidade (LGPD)
                  </Link>{' '}
                  do Banco Samsung Brasil S.A.
                </span>
              </label>

              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(2)} className="samsung-btn-outline px-5 py-3 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <ArrowLeft size={15} /> Voltar
                </button>
                <button type="submit" disabled={busy} className="flex-1 samsung-btn-blue py-3.5 text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
                  <ShieldCheck size={16} />
                  {busy ? 'Abrindo sua conta...' : 'Finalizar e abrir conta'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
