'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  Laptop,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';
import { lookupCep } from '@/lib/viacep';
import { evaluateInternetPassword, evaluateNumericPin } from '@/lib/passwordRules';

interface AssetItem {
  id: string;
  assetType: string;
  description: string;
  estimatedValue: number;
  details?: string;
}

interface DeviceItem {
  id: string;
  deviceFingerprint: string;
  deviceName: string;
  browser?: string;
  operatingSystem?: string;
  deviceType?: string;
  lastSeenAt?: string;
}

interface CardPinItem {
  id: string;
  nickname: string;
  cardNumberMasked: string;
  tier?: string;
  status: string;
  hasCustomPin: boolean;
}

interface FullProfileResponse {
  accountId: string;
  ownerName: string;
  cpfMasked: string;
  bankCode: string;
  bankName: string;
  branchNumber: string;
  accountNumber: string;
  status: string;
  email: string;
  phone: string;
  birthDate: string;
  maritalStatus: string;
  formattedAddress: string;
  cep: string;
  street: string;
  addressNumber: string;
  complement: string;
  neighborhood: string;
  city: string;
  stateCode: string;
  occupation: string;
  monthlyIncome: number;
  educationLevel: string;
  scrAuthorized: boolean;
  scrAuthorizedAt?: string | null;
  sicorAuthorized: boolean;
  sicorAuthorizedAt?: string | null;
  hasTransactionPassword: boolean;
  totalAssetsValue: number;
  assets: AssetItem[];
  devices: DeviceItem[];
  cards: CardPinItem[];
}

type ProfileTab = 'personal' | 'professional' | 'authorizations' | 'devices' | 'passwords';

type PendingAuth =
  | { type: 'revokeDevice'; deviceId: string; deviceName: string }
  | { type: 'changeInternetPass' }
  | { type: 'changeTxPass' }
  | { type: 'changeCardPin' };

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

const ASSET_TYPE_LABELS: Record<string, string> = {
  REAL_ESTATE: 'Imóvel',
  VEHICLE: 'Veículo',
  FINANCIAL: 'Aplicações financeiras',
  COMPANY: 'Participação societária / MEI',
  OTHER: 'Outro patrimônio',
};

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDateTime(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

function getClientDevicePayload() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let fp = typeof localStorage !== 'undefined' ? localStorage.getItem('sw_device_fp') : null;
  if (!fp && typeof localStorage !== 'undefined') {
    fp = `dev-${crypto.randomUUID()}`;
    localStorage.setItem('sw_device_fp', fp);
  }
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = ua.includes('Windows') ? 'Windows' : ua.includes('Mac OS') ? 'macOS' : ua.includes('Android') ? 'Android' : ua.includes('iPhone') ? 'iOS' : ua.includes('Linux') ? 'Linux' : 'Web';
  const browser = ua.includes('Edg/') ? 'Microsoft Edge' : ua.includes('Chrome/') ? 'Google Chrome' : ua.includes('Firefox/') ? 'Mozilla Firefox' : ua.includes('Safari/') ? 'Safari' : 'Navegador';
  return {
    deviceFingerprint: fp || 'web-session',
    deviceName: `${browser} em ${os}`,
    browser,
    operatingSystem: os,
    deviceType: isMobile ? 'MOBILE' : 'DESKTOP',
  };
}

export default function ProfilePage() {
  const router = useRouter();
  const [tab, setTab] = useState<ProfileTab>('personal');
  const [data, setData] = useState<FullProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedBank, setCopiedBank] = useState(false);
  const [currentFp, setCurrentFp] = useState('');

  // Form Dados Cadastrais
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [addressNumber, setAddressNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('SP');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepHint, setCepHint] = useState('');
  const [occupation, setOccupation] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [educationLevel, setEducationLevel] = useState('Ensino Superior Completo');

  // Novo Bem Patrimonial
  const [newAssetType, setNewAssetType] = useState('REAL_ESTATE');
  const [newAssetDesc, setNewAssetDesc] = useState('');
  const [newAssetValue, setNewAssetValue] = useState('');
  const [newAssetDetails, setNewAssetDetails] = useState('');

  // Senhas (com validação da senha atual antes de alterar)
  const [currentInternetPass, setCurrentInternetPass] = useState('');
  const [newInternetPass, setNewInternetPass] = useState('');
  const [confirmInternetPass, setConfirmInternetPass] = useState('');
  const [stokenOnlyOpen, setStokenOnlyOpen] = useState(false);
  const [stokenOnlyCode, setStokenOnlyCode] = useState('');
  const [stokenOnlyErr, setStokenOnlyErr] = useState('');
  const [stokenOnlyBusy, setStokenOnlyBusy] = useState(false);

  const [currentTxPass, setCurrentTxPass] = useState('');
  const [newTxPass, setNewTxPass] = useState('');
  const [confirmTxPass, setConfirmTxPass] = useState('');

  const [selectedCardId, setSelectedCardId] = useState('');
  const [currentCardPin, setCurrentCardPin] = useState('');
  const [newCardPin, setNewCardPin] = useState('');
  const [confirmCardPin, setConfirmCardPin] = useState('');

  // Step-up Modal
  const [pendingAuth, setPendingAuth] = useState<PendingAuth | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadProfile(registerDevice = false) {
    setLoading(true);
    setError('');
    try {
      const dev = getClientDevicePayload();
      setCurrentFp(dev.deviceFingerprint);
      if (registerDevice) {
        await api.post('/profile/devices/heartbeat', dev).catch(() => {});
      }
      const res = await api.get<FullProfileResponse>('/profile');
      const d = res.data;
      setData(d);
      setOwnerName(d.ownerName || '');
      setEmail(d.email || '');
      setPhone(d.phone || '');
      setBirthDate(d.birthDate || '');
      setMaritalStatus(d.maritalStatus || 'Solteiro(a)');
      setCep(d.cep || '');
      setStreet(d.street || '');
      setAddressNumber(d.addressNumber || '');
      setComplement(d.complement || '');
      setNeighborhood(d.neighborhood || '');
      setCity(d.city || '');
      setStateCode(d.stateCode || 'SP');
      setOccupation(d.occupation || '');
      setMonthlyIncome(d.monthlyIncome ? String(d.monthlyIncome) : '');
      setEducationLevel(d.educationLevel || 'Ensino Superior Completo');
      if (d.cards?.length > 0 && !selectedCardId) setSelectedCardId(d.cards[0].id);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar seus dados cadastrais.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadProfile(true);
  }, [router]);

  async function handleProfileCepChange(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    const formatted = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
    setCep(formatted);
    setCepHint('');
    if (digits.length === 8) {
      setCepLoading(true);
      const addr = await lookupCep(digits);
      setCepLoading(false);
      if (addr) {
        if (addr.street) setStreet(addr.street);
        if (addr.neighborhood) setNeighborhood(addr.neighborhood);
        if (addr.city) setCity(addr.city);
        if (addr.stateCode) setStateCode(addr.stateCode);
        setCepHint('Endereço preenchido via CEP.');
      } else {
        setCepHint('CEP não encontrado.');
      }
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.put<{ message: string }>('/profile', {
        ownerName: ownerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        birthDate: birthDate || null,
        maritalStatus,
        cep: cep.trim(),
        street: street.trim(),
        addressNumber: addressNumber.trim(),
        complement: complement.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        stateCode,
        occupation: occupation.trim(),
        monthlyIncome: monthlyIncome ? Number(monthlyIncome.replace(',', '.')) : 0,
        educationLevel,
      });
      setNotice(res.data?.message || 'Dados salvos com sucesso.');
      await loadProfile(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Não foi possível salvar seus dados.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAsset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/profile/assets', {
        assetType: newAssetType,
        description: newAssetDesc.trim(),
        estimatedValue: Number(newAssetValue.replace(',', '.')),
        details: newAssetDetails.trim() || null,
      });
      setNewAssetDesc('');
      setNewAssetValue('');
      setNewAssetDetails('');
      setNotice('Bem patrimonial adicionado ao seu cadastro.');
      await loadProfile(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao adicionar bem.');
    }
  }

  async function handleDeleteAsset(id: string) {
    try {
      await api.delete(`/profile/assets/${id}`);
      setNotice('Item removido do seu patrimônio declarado.');
      await loadProfile(false);
    } catch {}
  }

  async function handleToggleAuthorization(field: 'scrAuthorized' | 'sicorAuthorized', nextVal: boolean) {
    setError('');
    setNotice('');
    try {
      const res = await api.put<{ message: string }>('/profile/authorizations', { [field]: nextVal });
      setNotice(res.data?.message || 'Autorização atualizada.');
      await loadProfile(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Não foi possível atualizar a autorização.');
    }
  }

  async function handleConfirmStepUp(creds: { password: string; stoken: string }) {
    if (!pendingAuth) return;
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      if (pendingAuth.type === 'revokeDevice') {
        const res = await api.post<{ message: string }>(`/profile/devices/${pendingAuth.deviceId}/revoke`, creds);
        setNotice(res.data?.message || 'Dispositivo revogado.');
      } else if (pendingAuth.type === 'changeInternetPass') {
        const res = await api.put<{ message: string }>('/profile/passwords/internet', {
          currentPassword: creds.password,
          newPassword: newInternetPass,
          stoken: creds.stoken,
        });
        setNewInternetPass('');
        setConfirmInternetPass('');
        setNotice(res.data?.message || 'Senha do Internet Banking alterada.');
      } else if (pendingAuth.type === 'changeTxPass') {
        const res = await api.put<{ message: string }>('/profile/passwords/transaction', {
          currentTransactionPassword: currentTxPass || null,
          newTransactionPassword: newTxPass,
          currentPassword: creds.password,
          stoken: creds.stoken,
        });
        setCurrentTxPass('');
        setNewTxPass('');
        setConfirmTxPass('');
        setNotice(res.data?.message || 'Senha de transações atualizada.');
      } else if (pendingAuth.type === 'changeCardPin') {
        const res = await api.put<{ message: string }>('/profile/passwords/card', {
          cardId: selectedCardId,
          currentPin: currentCardPin || null,
          newPin: newCardPin,
          currentPassword: creds.password,
          stoken: creds.stoken,
        });
        setCurrentCardPin('');
        setNewCardPin('');
        setConfirmCardPin('');
        setNotice(res.data?.message || 'Senha do cartão atualizada.');
      }
      setPendingAuth(null);
      await loadProfile(false);
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível concluir a operação.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleConfirmInternetPass(e: React.FormEvent) {
    e.preventDefault();
    setStokenOnlyErr('');
    if (stokenOnlyCode.replace(/\D/g, '').length !== 6) {
      setStokenOnlyErr('Informe o código SToken de 6 dígitos.');
      return;
    }
    setStokenOnlyBusy(true);
    try {
      const res = await api.put<{ message: string }>('/profile/passwords/internet', {
        currentPassword: currentInternetPass,
        newPassword: newInternetPass,
        stoken: stokenOnlyCode.replace(/\D/g, ''),
      });
      setStokenOnlyOpen(false);
      setStokenOnlyCode('');
      setCurrentInternetPass('');
      setNewInternetPass('');
      setConfirmInternetPass('');
      setNotice(res.data?.message || 'Senha de acesso alterada com sucesso.');
      await loadProfile(false);
    } catch (err: any) {
      setStokenOnlyErr(err.response?.data?.message || 'Senha atual ou SToken inválidos.');
    } finally {
      setStokenOnlyBusy(false);
    }
  }

  const selectedCardObj = data?.cards?.find((c) => c.id === selectedCardId) || null;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Dados Cadastrais</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Consulte sua agência e conta, mantenha seu cadastro atualizado, gerencie autorizações, dispositivos e senhas.
          </p>
        </div>
        <button type="button" onClick={() => loadProfile(false)} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start">
          <RefreshCw size={15} /> Atualizar
        </button>
      </header>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading || !data ? (
        <div className="samsung-card py-16"><SamsungLoader label="Carregando seu cadastro..." /></div>
      ) : (
        <>
          {/* CARTÃO DE DADOS BANCÁRIOS: BANCO, AGÊNCIA E CONTA */}
          <section className="samsung-card sw-card-enter p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Titular</p>
                <p className="text-[18px] font-bold text-(--sw-text)">{data.ownerName}</p>
                <p className="text-[12px] text-(--sw-text-secondary) font-mono">CPF {data.cpfMasked}</p>
              </div>
              <span className="hidden sm:block h-10 w-px bg-(--sw-border)" />
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Instituição</p>
                <p className="text-[14px] font-bold text-(--sw-text)">{data.bankCode} - {data.bankName}</p>
                <p className="text-[11.5px] text-(--sw-success) font-semibold">Conta ativa</p>
              </div>
              <span className="hidden sm:block h-10 w-px bg-(--sw-border)" />
              <div className="flex items-center gap-6 tabular-nums">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Agência</p>
                  <p className="font-mono text-[20px] font-extrabold text-(--sw-blue)">{data.branchNumber}</p>
                </div>
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Conta</p>
                  <p className="font-mono text-[20px] font-extrabold text-(--sw-blue)">{data.accountNumber}</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(
                  `${data.bankCode} - ${data.bankName} | Agência: ${data.branchNumber} | Conta: ${data.accountNumber} | Titular: ${data.ownerName}`
                );
                setCopiedBank(true);
                setTimeout(() => setCopiedBank(false), 1800);
              }}
              className="samsung-btn-outline inline-flex items-center gap-2 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer self-start lg:self-center shrink-0"
            >
              {copiedBank ? <Check size={14} /> : <Copy size={14} />}
              {copiedBank ? 'Dados copiados' : 'Copiar agência e conta'}
            </button>
          </section>

          {/* ABAS DE CADASTRO */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'personal', label: 'Pessoais e Endereço', icon: User },
              { id: 'professional', label: 'Renda, Profissão e Bens', icon: Briefcase },
              { id: 'authorizations', label: 'Autorizações SCR / SICOR', icon: Building2 },
              { id: 'devices', label: `Dispositivos (${data.devices.length})`, icon: Laptop },
              { id: 'passwords', label: 'Senhas', icon: KeyRound },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => { setTab(id as ProfileTab); setError(''); setNotice(''); }}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer ${
                  tab === id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {/* ABA 1: DADOS PESSOAIS E ENDEREÇO */}
          {tab === 'personal' && (
            <form onSubmit={handleSaveProfile} className="samsung-card sw-fade-in p-6 lg:p-7 space-y-5">
              <h2 className="text-[17px] font-bold text-(--sw-text)">Informações pessoais e endereço residencial</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Nome completo</label>
                  <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">CPF</label>
                  <input type="text" disabled value={data.cpfMasked} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px] font-mono opacity-70" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">E-mail</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Telefone celular</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-0000" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px] font-mono" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Data de nascimento</label>
                  <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13.5px]" />
                </div>
              </div>

              <div className="pt-4 border-t border-(--sw-border) space-y-3">
                <p className="text-[13px] font-bold text-(--sw-text)">Endereço residencial</p>
                <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">CEP</label>
                    <input type="text" value={cep} onChange={(e) => handleProfileCepChange(e.target.value)} placeholder="01310-100" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono" />
                    {cepLoading && <p className="text-[10px] text-(--sw-blue) font-semibold mt-1">Buscando...</p>}
                    {!cepLoading && cepHint && <p className="text-[10px] text-(--sw-text-muted) mt-1">{cepHint}</p>}
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Logradouro</label>
                    <input type="text" value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Rua / Avenida" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Número</label>
                    <input type="text" value={addressNumber} onChange={(e) => setAddressNumber(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Complemento</label>
                    <input type="text" value={complement} onChange={(e) => setComplement(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Bairro</label>
                    <input type="text" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Cidade</label>
                    <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">UF</label>
                    <input type="text" maxLength={2} value={stateCode} onChange={(e) => setStateCode(e.target.value.toUpperCase())} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono uppercase" />
                  </div>
                </div>
              </div>

              <button type="submit" disabled={saving} className="samsung-btn-blue px-6 py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </form>
          )}

          {/* ABA 2: PROFISSÃO, RENDA, ESCOLARIDADE E BENS PATRIMONIAIS */}
          {tab === 'professional' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 sw-fade-in">
              <form onSubmit={handleSaveProfile} className="xl:col-span-5 samsung-card p-6 space-y-4 self-start">
                <h2 className="text-[17px] font-bold text-(--sw-text)">Renda, profissão e escolaridade</h2>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Profissão / Ocupação</label>
                  <input type="text" value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="Ex.: Desenvolvedor de Software" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Renda mensal bruta (R$)</label>
                  <input type="number" step="0.01" min="0" value={monthlyIncome} onChange={(e) => setMonthlyIncome(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[14px] font-bold tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Escolaridade</label>
                  <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                    {EDUCATION_OPTIONS.map((ed) => <option key={ed} value={ed}>{ed}</option>)}
                  </select>
                </div>
                <button type="submit" disabled={saving} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
                  {saving ? 'Salvando...' : 'Atualizar dados profissionais'}
                </button>
              </form>

              <div className="xl:col-span-7 samsung-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[17px] font-bold text-(--sw-text)">Bens e patrimônio declarado</h2>
                    <p className="text-[12px] text-(--sw-text-secondary)">
                      Informe imóveis, veículos ou outros bens para manter seu perfil financeiro completo.
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Total declarado</p>
                    <p className="text-[20px] font-extrabold text-(--sw-blue)">{formatBRL(data.totalAssetsValue)}</p>
                  </div>
                </div>

                <form onSubmit={handleAddAsset} className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
                  <p className="text-[12px] font-bold text-(--sw-text)">Adicionar bem</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select value={newAssetType} onChange={(e) => setNewAssetType(e.target.value)} className="sw-input rounded-2xl px-3 py-2 text-[12.5px]">
                      {Object.entries(ASSET_TYPE_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
                    </select>
                    <input type="text" required value={newAssetDesc} onChange={(e) => setNewAssetDesc(e.target.value)} placeholder="Ex.: Apartamento próprio" className="sw-input rounded-2xl px-3.5 py-2 text-[12.5px]" />
                    <input type="number" step="100" min="1" required value={newAssetValue} onChange={(e) => setNewAssetValue(e.target.value)} placeholder="Valor estimado (R$)" className="sw-input rounded-2xl px-3.5 py-2 text-[12.5px] font-bold tabular-nums" />
                  </div>
                  <div className="flex gap-2.5">
                    <input type="text" value={newAssetDetails} onChange={(e) => setNewAssetDetails(e.target.value)} placeholder="Observação opcional (ex.: quitado, ano 2023)" className="flex-1 sw-input rounded-2xl px-3.5 py-2 text-[12.5px]" />
                    <button type="submit" className="samsung-btn-blue inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold cursor-pointer">
                      <Plus size={14} /> Adicionar
                    </button>
                  </div>
                </form>

                {data.assets.length === 0 ? (
                  <p className="text-[13px] text-(--sw-text-muted) text-center py-6">Nenhum bem declarado ainda.</p>
                ) : (
                  <ul className="divide-y divide-(--sw-border)">
                    {data.assets.map((a) => (
                      <li key={a.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                            {ASSET_TYPE_LABELS[a.assetType] || a.assetType}
                          </span>
                          <p className="text-[14px] font-bold text-(--sw-text) mt-0.5">{a.description}</p>
                          {a.details && <p className="text-[11.5px] text-(--sw-text-muted)">{a.details}</p>}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[15px] font-bold text-(--sw-text) tabular-nums">{formatBRL(a.estimatedValue)}</span>
                          <button type="button" onClick={() => handleDeleteAsset(a.id)} className="p-2 rounded-full text-(--sw-danger) hover:bg-(--sw-danger-bg) cursor-pointer">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* ABA 3: AUTORIZAÇÕES SCR E SICOR (BACEN) */}
          {tab === 'authorizations' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sw-fade-in">
              <div className="samsung-card p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-bold text-(--sw-text)">SCR · Sistema de Informações de Crédito</h2>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${data.scrAuthorized ? 'bg-(--sw-success-bg) text-(--sw-success)' : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'}`}>
                      {data.scrAuthorized ? 'Autorizado' : 'Não autorizado'}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-(--sw-text-secondary) leading-relaxed">
                    Autoriza o Banco Samsung a consultar dados sobre suas operações de crédito registradas no SCR do Banco Central do Brasil, auxiliando na avaliação de cartões, limites e financiamentos.
                  </p>
                  {data.scrAuthorizedAt && (
                    <p className="text-[11px] text-(--sw-text-muted)">Última atualização: {formatDateTime(data.scrAuthorizedAt)}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleAuthorization('scrAuthorized', !data.scrAuthorized)}
                  className={`py-2.5 px-5 text-[12.5px] font-semibold cursor-pointer self-start ${data.scrAuthorized ? 'samsung-btn-outline text-(--sw-danger)' : 'samsung-btn-blue'}`}
                >
                  {data.scrAuthorized ? 'Revogar autorização SCR' : 'Autorizar consulta SCR'}
                </button>
              </div>

              <div className="samsung-card p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-bold text-(--sw-text)">SICOR · Crédito Rural e Proagro</h2>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${data.sicorAuthorized ? 'bg-(--sw-success-bg) text-(--sw-success)' : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'}`}>
                      {data.sicorAuthorized ? 'Autorizado' : 'Não autorizado'}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-(--sw-text-secondary) leading-relaxed">
                    Autoriza o Banco Samsung a consultar informações de operações de crédito rural e cobertura do Proagro registradas no Sistema de Operações do Crédito Rural do Banco Central.
                  </p>
                  {data.sicorAuthorizedAt && (
                    <p className="text-[11px] text-(--sw-text-muted)">Última atualização: {formatDateTime(data.sicorAuthorizedAt)}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleAuthorization('sicorAuthorized', !data.sicorAuthorized)}
                  className={`py-2.5 px-5 text-[12.5px] font-semibold cursor-pointer self-start ${data.sicorAuthorized ? 'samsung-btn-outline text-(--sw-danger)' : 'samsung-btn-blue'}`}
                >
                  {data.sicorAuthorized ? 'Revogar autorização SICOR' : 'Autorizar consulta SICOR'}
                </button>
              </div>
            </div>
          )}

          {/* ABA 4: DISPOSITIVOS CONECTADOS COM REVOGAÇÃO */}
          {tab === 'devices' && (
            <div className="samsung-card sw-fade-in p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold text-(--sw-text)">Dispositivos conectados ({data.devices.length})</h2>
                  <p className="text-[12.5px] text-(--sw-text-secondary)">
                    Acompanhe os navegadores e aparelhos autorizados na sua conta. Caso não reconheça algum acesso, revogue imediatamente.
                  </p>
                </div>
              </div>

              {data.devices.length === 0 ? (
                <p className="text-[13px] text-(--sw-text-muted) py-6 text-center">Nenhum dispositivo ativo listado.</p>
              ) : (
                <div className="divide-y divide-(--sw-border)">
                  {data.devices.map((dev) => {
                    const isThis = dev.deviceFingerprint === currentFp;
                    const Icon = dev.deviceType === 'MOBILE' ? Smartphone : Laptop;
                    return (
                      <div key={dev.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="w-10 h-10 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
                            <Icon size={18} />
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-[14px] font-bold text-(--sw-text)">{dev.deviceName}</p>
                              {isThis && (
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
                                  Este dispositivo
                                </span>
                              )}
                            </div>
                            <p className="text-[12px] text-(--sw-text-secondary)">
                              {dev.browser || 'Navegador'} · {dev.operatingSystem || 'Sistema'} · Último acesso: {formatDateTime(dev.lastSeenAt)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setAuthErr('');
                            setPendingAuth({ type: 'revokeDevice', deviceId: dev.id, deviceName: dev.deviceName });
                          }}
                          className="samsung-btn-outline px-4 py-2 text-[12px] font-semibold text-(--sw-danger) cursor-pointer self-start sm:self-center shrink-0"
                        >
                          Revogar acesso
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ABA 5: CENTRAL DE SENHAS (EXIGE SENHA ATUAL + VALIDAÇÃO ANTES DE ALTERAR) */}
          {tab === 'passwords' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sw-fade-in">
              {/* 1. Senha do Internet Banking */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setError('');
                  if (!currentInternetPass) {
                    setError('Informe sua senha atual do Internet Banking.');
                    return;
                  }
                  const inetChk = evaluateInternetPassword(newInternetPass, { ownerName, birthDate });
                  const failedInet = inetChk.find((c) => !c.ok);
                  if (failedInet) {
                    setError(`Nova senha inválida: ${failedInet.label}.`);
                    return;
                  }
                  if (newInternetPass === currentInternetPass) {
                    setError('A nova senha deve ser diferente da senha atual.');
                    return;
                  }
                  if (newInternetPass !== confirmInternetPass) {
                    setError('A confirmação da nova senha não confere.');
                    return;
                  }
                  setStokenOnlyErr('');
                  setStokenOnlyCode('');
                  setStokenOnlyOpen(true);
                }}
                className="samsung-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Lock size={18} className="text-(--sw-blue)" />
                    <h2 className="text-[16px] font-bold text-(--sw-text)">Senha do Internet Banking</h2>
                  </div>
                  <p className="text-[12px] text-(--sw-text-secondary)">
                    Usada para entrar na sua conta e autorizar operações junto com o SToken.
                  </p>
                  <input type="password" required value={currentInternetPass} onChange={(e) => setCurrentInternetPass(e.target.value)} placeholder="Senha atual" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <input type="password" required minLength={8} value={newInternetPass} onChange={(e) => setNewInternetPass(e.target.value)} placeholder="Nova senha (mín. 8 caracteres)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <input type="password" required minLength={8} value={confirmInternetPass} onChange={(e) => setConfirmInternetPass(e.target.value)} placeholder="Confirmar nova senha" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  {newInternetPass.length > 0 && (
                    <ul className="space-y-1 text-[10.5px]">
                      {evaluateInternetPassword(newInternetPass, { ownerName, birthDate }).map((c) => (
                        <li key={c.id} className={`flex items-center gap-1.5 ${c.ok ? 'text-(--sw-success) font-semibold' : 'text-(--sw-text-muted)'}`}>
                          <Check size={11} className={c.ok ? 'opacity-100' : 'opacity-30'} /> <span>{c.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button type="submit" className="w-full samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer">
                  Validar e alterar senha
                </button>
              </form>

              {/* 2. Senha de Transações (6 dígitos) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setError('');
                  if (data.hasTransactionPassword && currentTxPass.replace(/\D/g, '').length !== 6) {
                    setError('Informe sua senha de transações atual (6 dígitos).');
                    return;
                  }
                  const txChk = evaluateNumericPin(newTxPass, 6, { birthDate });
                  const failedTx = txChk.find((c) => !c.ok);
                  if (failedTx) {
                    setError(`Nova senha de transações inválida: ${failedTx.label}.`);
                    return;
                  }
                  if (data.hasTransactionPassword && newTxPass === currentTxPass) {
                    setError('A nova senha de transações deve ser diferente da atual.');
                    return;
                  }
                  if (newTxPass !== confirmTxPass) {
                    setError('A confirmação da nova senha de transações não confere.');
                    return;
                  }
                  setAuthErr('');
                  setPendingAuth({ type: 'changeTxPass' });
                }}
                className="samsung-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={18} className="text-(--sw-blue)" />
                      <h2 className="text-[16px] font-bold text-(--sw-text)">Senha de Transações</h2>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-(--sw-surface-muted) text-(--sw-text-secondary)">
                      {data.hasTransactionPassword ? 'Ativa' : 'Não definida'}
                    </span>
                  </div>
                  <p className="text-[12px] text-(--sw-text-secondary)">
                    PIN numérico de 6 dígitos para assinatura eletrônica de Pix, transferências e investimentos.
                  </p>
                  {data.hasTransactionPassword ? (
                    <input type="password" inputMode="numeric" required maxLength={6} value={currentTxPass} onChange={(e) => setCurrentTxPass(e.target.value.replace(/\D/g, ''))} placeholder="Senha de transações atual (6 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                  ) : (
                    <p className="text-[11px] bg-(--sw-blue-soft) text-(--sw-blue) rounded-xl p-2.5">
                      Primeiro cadastro: defina sua senha de 6 dígitos agora. Nas próximas alterações, a senha anterior será solicitada e validada.
                    </p>
                  )}
                  <input type="password" inputMode="numeric" required maxLength={6} value={newTxPass} onChange={(e) => setNewTxPass(e.target.value.replace(/\D/g, ''))} placeholder="Nova senha (6 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                  <input type="password" inputMode="numeric" required maxLength={6} value={confirmTxPass} onChange={(e) => setConfirmTxPass(e.target.value.replace(/\D/g, ''))} placeholder="Confirmar nova senha (6 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                  {newTxPass.length > 0 && (
                    <ul className="space-y-1 text-[10.5px]">
                      {evaluateNumericPin(newTxPass, 6, { birthDate }).map((c) => (
                        <li key={c.id} className={`flex items-center gap-1.5 ${c.ok ? 'text-(--sw-success) font-semibold' : 'text-(--sw-text-muted)'}`}>
                          <Check size={11} className={c.ok ? 'opacity-100' : 'opacity-30'} /> <span>{c.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button type="submit" className="w-full samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer">
                  {data.hasTransactionPassword ? 'Validar e alterar senha' : 'Definir senha de transações'}
                </button>
              </form>

              {/* 3. Senha do Cartão (4 dígitos) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setError('');
                  if (!selectedCardId) {
                    setError('Selecione um cartão Banco Samsung.');
                    return;
                  }
                  if (selectedCardObj?.hasCustomPin && currentCardPin.replace(/\D/g, '').length !== 4) {
                    setError('Informe a senha atual de 4 dígitos deste cartão.');
                    return;
                  }
                  const pinChk = evaluateNumericPin(newCardPin, 4, { birthDate });
                  const failedPin = pinChk.find((c) => !c.ok);
                  if (failedPin) {
                    setError(`Nova senha do cartão inválida: ${failedPin.label}.`);
                    return;
                  }
                  if (selectedCardObj?.hasCustomPin && newCardPin === currentCardPin) {
                    setError('A nova senha do cartão deve ser diferente da atual.');
                    return;
                  }
                  if (newCardPin !== confirmCardPin) {
                    setError('A confirmação da nova senha do cartão não confere.');
                    return;
                  }
                  setAuthErr('');
                  setPendingAuth({ type: 'changeCardPin' });
                }}
                className="samsung-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <CreditCard size={18} className="text-(--sw-blue)" />
                    <h2 className="text-[16px] font-bold text-(--sw-text)">Senha do Cartão (4 dígitos)</h2>
                  </div>
                  <p className="text-[12px] text-(--sw-text-secondary)">
                    Usada em compras presenciais na maquininha e saques com seu cartão físico Banco Samsung.
                  </p>
                  {data.cards.length === 0 ? (
                    <p className="text-[12px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-xl p-3">
                      Peça um cartão Banco Samsung em Carteira para definir a senha de 4 dígitos.
                    </p>
                  ) : (
                    <>
                      <select
                        value={selectedCardId}
                        onChange={(e) => {
                          setSelectedCardId(e.target.value);
                          setCurrentCardPin('');
                        }}
                        className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[12.5px]"
                      >
                        {data.cards.map((c) => (
                          <option key={c.id} value={c.id}>{c.nickname} · {c.cardNumberMasked}</option>
                        ))}
                      </select>
                      {selectedCardObj?.hasCustomPin ? (
                        <input type="password" inputMode="numeric" required maxLength={4} value={currentCardPin} onChange={(e) => setCurrentCardPin(e.target.value.replace(/\D/g, ''))} placeholder="Senha atual do cartão (4 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                      ) : (
                        <p className="text-[11px] bg-(--sw-blue-soft) text-(--sw-blue) rounded-xl p-2.5">
                          Primeiro cadastro do PIN deste cartão. Após definir, qualquer alteração exigirá a senha atual de 4 dígitos.
                        </p>
                      )}
                      <input type="password" inputMode="numeric" required maxLength={4} value={newCardPin} onChange={(e) => setNewCardPin(e.target.value.replace(/\D/g, ''))} placeholder="Nova senha (4 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                      <input type="password" inputMode="numeric" required maxLength={4} value={confirmCardPin} onChange={(e) => setConfirmCardPin(e.target.value.replace(/\D/g, ''))} placeholder="Confirmar nova senha (4 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tracking-widest" />
                      {newCardPin.length > 0 && (
                        <ul className="space-y-1 text-[10.5px]">
                          {evaluateNumericPin(newCardPin, 4, { birthDate }).map((c) => (
                            <li key={c.id} className={`flex items-center gap-1.5 ${c.ok ? 'text-(--sw-success) font-semibold' : 'text-(--sw-text-muted)'}`}>
                              <Check size={11} className={c.ok ? 'opacity-100' : 'opacity-30'} /> <span>{c.label}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
                <button type="submit" disabled={data.cards.length === 0} className="w-full samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-40">
                  {selectedCardObj?.hasCustomPin ? 'Validar e alterar senha do cartão' : 'Definir senha do cartão'}
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* MODAL CONFIRMAÇÃO STOKEN (SENHA ATUAL JÁ INFORMADA NO FORMULÁRIO) */}
      {stokenOnlyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-sm p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Confirmar com SToken</h2>
              <button type="button" onClick={() => setStokenOnlyOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            <p className="text-[12px] text-(--sw-text-secondary)">
              Digite o código SToken atual (6 dígitos) para validar sua senha antiga e concluir a alteração.
            </p>
            {stokenOnlyErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{stokenOnlyErr}</div>}
            <form onSubmit={handleConfirmInternetPass} className="space-y-3.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={stokenOnlyCode}
                onChange={(e) => setStokenOnlyCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full sw-input rounded-2xl px-4 py-3 text-center text-[20px] font-mono font-bold tracking-[0.28em]"
              />
              <button type="submit" disabled={stokenOnlyBusy} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
                {stokenOnlyBusy ? 'Validando...' : 'Confirmar alteração'}
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={pendingAuth !== null}
        title={
          pendingAuth?.type === 'revokeDevice'
            ? `Revogar ${pendingAuth.deviceName}`
            : pendingAuth?.type === 'changeInternetPass'
            ? 'Confirmar senha atual e SToken'
            : pendingAuth?.type === 'changeTxPass'
            ? 'Confirmar alteração da senha de transações'
            : 'Confirmar alteração da senha do cartão'
        }
        busy={authBusy}
        error={authErr}
        onClose={() => { setPendingAuth(null); setAuthErr(''); }}
        onConfirm={handleConfirmStepUp}
      />
    </div>
  );
}
