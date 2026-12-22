'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  IdCard,
  Lock,
  Plane,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  TrainFront,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';

interface CardItem {
  id: string;
  cardNumberMasked?: string;
  type?: string;
  status?: string;
  expirationDate?: string;
  brand?: string;
  tier?: string;
  nickname?: string;
  issuerName?: string;
  external?: boolean;
  cardFunction?: string;
  holderName?: string;
  creditLimit?: number;
  usedLimit?: number;
  availableLimit?: number;
  annualFee?: number;
  dueDay?: number | null;
  closingDay?: number | null;
  loungeEligible?: boolean;
  loungeQuotaAnnual?: number | null;
  loungeVisitsUsed?: number;
  loungeGuestsPerVisit?: number;
}

interface RevealedInfo {
  cvv: string;
  cardNumber: string;
  expirationDate: string;
  holderName?: string;
  numberComplete: boolean;
}

interface LoungePassItem {
  id: string;
  cardId: string;
  cardTier: string;
  airportCode: string;
  loungeName: string;
  guestsCount: number;
  qrToken: string;
  complimentary: boolean;
  feeUsd: number;
  status: string;
  createdAt?: string;
}

interface WalletPassItem {
  id: string;
  category: 'TRANSPORT' | 'COUPON' | 'LOYALTY' | 'DIGITAL_ID' | 'BOARDING_PASS';
  title: string;
  provider?: string;
  codeValue?: string | null;
  displayCodeMasked?: string;
  subtitle?: string;
  balanceOrPoints?: number | null;
  expiresAt?: string;
  accentColor?: string;
}

interface RewardsState {
  points: number;
  options: { id: string; title: string; description: string; pointsCost: number }[];
}

type MainTab = 'cards' | 'lounges' | 'passes';

const VISA_TIERS = [
  { value: 'CLASSIC', label: 'Visa Classic', fee: 'Isenta', lounge: 'Sem sala VIP' },
  { value: 'GOLD', label: 'Visa Gold', fee: 'Isenta', lounge: 'Sem sala VIP' },
  { value: 'PLATINUM', label: 'Visa Platinum', fee: 'R$ 360/ano', lounge: 'DragonPass pago (US$ 49)' },
  { value: 'SIGNATURE', label: 'Visa Signature', fee: 'R$ 540/ano', lounge: 'DragonPass pago (US$ 49)' },
  { value: 'INFINITE', label: 'Visa Infinite', fee: 'R$ 960/ano', lounge: '4 visitas grátis/ano' },
  { value: 'INFINITE_PRIVATE', label: 'Visa Infinite Private', fee: 'R$ 1.800/ano', lounge: 'Ilimitado + 2 convidados' },
];

const EXTERNAL_ISSUERS = [
  'Nubank',
  'Itaú',
  'Bradesco',
  'Banco do Brasil',
  'Santander',
  'Inter',
  'C6 Bank',
  'Caixa',
  'Outro',
];

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v);
}

function formatExpiration(raw?: string) {
  if (!raw) return '—';
  const match = raw.match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[2]}/${match[1].slice(2)}`;
  return raw;
}

function tierLabel(tier?: string, isExternal?: boolean) {
  if (isExternal) return 'Externo';
  switch ((tier || '').toUpperCase()) {
    case 'CLASSIC':
      return 'Classic';
    case 'GOLD':
      return 'Gold';
    case 'PLATINUM':
      return 'Platinum';
    case 'SIGNATURE':
      return 'Signature';
    case 'INFINITE':
      return 'Infinite';
    case 'INFINITE_PRIVATE':
      return 'Infinite Private';
    default:
      return tier || 'Visa';
  }
}

function functionLabel(fn?: string) {
  switch ((fn || '').toUpperCase()) {
    case 'DEBIT':
      return 'Débito';
    case 'MULTIPLE':
      return 'Múltiplo';
    default:
      return 'Crédito';
  }
}

function cardGradient(card: CardItem) {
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
      return 'bg-gradient-to-br from-[#0f0f12] via-[#27272a] to-[#09090b]';
    case 'INFINITE':
      return 'bg-gradient-to-br from-[#18181b] via-[#1e293b] to-[#0b1020]';
    case 'SIGNATURE':
      return 'bg-gradient-to-br from-[#0f172a] via-[#1428A0] to-[#091246]';
    case 'GOLD':
      return 'bg-gradient-to-br from-[#92691e] via-[#6e4f16] to-[#3f2c0b]';
    case 'CLASSIC':
      return 'bg-gradient-to-br from-[#1e40af] to-[#1e3a8a]';
    default:
      return 'bg-gradient-to-br from-[#1428A0] via-[#102080] to-[#0a134f]';
  }
}

function passIcon(cat: WalletPassItem['category']) {
  switch (cat) {
    case 'TRANSPORT':
      return TrainFront;
    case 'COUPON':
      return Tag;
    case 'LOYALTY':
      return Ticket;
    case 'DIGITAL_ID':
      return IdCard;
    case 'BOARDING_PASS':
      return Plane;
  }
}

function passLabel(cat: WalletPassItem['category']) {
  switch (cat) {
    case 'TRANSPORT':
      return 'Transporte';
    case 'COUPON':
      return 'Cupom';
    case 'LOYALTY':
      return 'Fidelidade';
    case 'DIGITAL_ID':
      return 'CPF Digital';
    case 'BOARDING_PASS':
      return 'Embarque';
  }
}

export default function CardsPage() {
  const router = useRouter();
  const revealTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [tab, setTab] = useState<MainTab>('cards');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [lounges, setLounges] = useState<LoungePassItem[]>([]);
  const [passes, setPasses] = useState<WalletPassItem[]>([]);
  const [rewards, setRewards] = useState<RewardsState>({ points: 0, options: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [revealed, setRevealed] = useState<Record<string, RevealedInfo>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal Emitir Samsung Visa
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueType, setIssueType] = useState<'VIRTUAL' | 'PHYSICAL'>('VIRTUAL');
  const [issueTier, setIssueTier] = useState('INFINITE');
  const [issueFn, setIssueFn] = useState<'CREDIT' | 'DEBIT' | 'MULTIPLE'>('CREDIT');
  const [issueLimit, setIssueLimit] = useState('');
  const [issueDueDay, setIssueDueDay] = useState('');
  const [issueNick, setIssueNick] = useState('');
  const [issueBusy, setIssueBusy] = useState(false);

  // Modal Cartão de Outro Banco
  const [extOpen, setExtOpen] = useState(false);
  const [extIssuer, setExtIssuer] = useState('Nubank');
  const [extCustomIssuer, setExtCustomIssuer] = useState('');
  const [extBrand, setExtBrand] = useState('MASTERCARD');
  const [extFn, setExtFn] = useState<'CREDIT' | 'DEBIT' | 'MULTIPLE'>('CREDIT');
  const [extNick, setExtNick] = useState('');
  const [extHolder, setExtHolder] = useState('');
  const [extNumber, setExtNumber] = useState('');
  const [extExp, setExtExp] = useState('12/30');
  const [extCvv, setExtCvv] = useState('');
  const [extLimit, setExtLimit] = useState('');
  const [extDueDay, setExtDueDay] = useState('');
  const [extBusy, setExtBusy] = useState(false);

  // DragonPass form
  const [dpCardId, setDpCardId] = useState('');
  const [dpAirport, setDpAirport] = useState('REC');
  const [dpLounge, setDpLounge] = useState('Sala VIP Recife (DragonPass)');
  const [dpGuests, setDpGuests] = useState(0);
  const [dpBusy, setDpBusy] = useState(false);

  // Passes form + filter
  const [passFilter, setPassFilter] = useState<'ALL' | WalletPassItem['category']>('ALL');
  const [passOpen, setPassOpen] = useState(false);
  const [pCat, setPCat] = useState<WalletPassItem['category']>('TRANSPORT');
  const [pTitle, setPTitle] = useState('');
  const [pProvider, setPProvider] = useState('');
  const [pCode, setPCode] = useState('');
  const [pSubtitle, setPSubtitle] = useState('');
  const [pExpires, setPExpires] = useState('');
  const [pBalance, setPBalance] = useState('');
  const [pBusy, setPBusy] = useState(false);

  function clearReveal(cardId: string) {
    if (revealTimersRef.current[cardId]) {
      clearTimeout(revealTimersRef.current[cardId]);
      delete revealTimersRef.current[cardId];
    }
    setRevealed((prev) => {
      if (!prev[cardId]) return prev;
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [cRes, lRes, pRes, rRes] = await Promise.all([
        api.get<CardItem[]>('/cards'),
        api.get<LoungePassItem[]>('/cards/lounge-passes'),
        api.get<WalletPassItem[]>('/wallet/passes'),
        api.get<RewardsState>('/wallet/rewards'),
      ]);

      const cardList = Array.isArray(cRes.data) ? cRes.data : [];
      setCards(cardList);
      setLounges(Array.isArray(lRes.data) ? lRes.data : []);
      setPasses(Array.isArray(pRes.data) ? pRes.data : []);
      if (rRes.data) setRewards(rRes.data);

      const eligible = cardList.filter((c) => c.loungeEligible && c.status === 'ACTIVE');
      setDpCardId((prev) =>
        prev && eligible.some((c) => c.id === prev) ? prev : eligible[0]?.id ?? ''
      );
    } catch (err: any) {
      if (err.response?.status === 401) {
        router.replace('/login');
      } else {
        setError('Não foi possível sincronizar os itens da carteira.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('wallet_token');
    if (!token) {
      router.replace('/login');
      return;
    }
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('tab') === 'passes') setTab('passes');
    if (qs.get('tab') === 'lounges') setTab('lounges');
    loadAll();

    return () => {
      Object.values(revealTimersRef.current).forEach((timer) => clearTimeout(timer));
      revealTimersRef.current = {};
    };
  }, [router]);

  const eligibleCards = useMemo(
    () => cards.filter((c) => c.loungeEligible && c.status === 'ACTIVE'),
    [cards]
  );

  const filteredPasses = useMemo(() => {
    if (passFilter === 'ALL') return passes;
    return passes.filter((p) => p.category === passFilter);
  }, [passes, passFilter]);

  async function handleIssueSamsung(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    let parsedLimit = 0;
    let parsedDueDay: number | null = null;

    if (issueFn !== 'DEBIT') {
      parsedLimit = Number(issueLimit.replace(',', '.'));
      parsedDueDay = Number(issueDueDay);
      if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
        setError('Informe um limite desejado maior que zero.');
        return;
      }
      if (!Number.isInteger(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 28) {
        setError('Escolha um dia de vencimento inteiro entre 1 e 28.');
        return;
      }
    }

    setIssueBusy(true);
    try {
      await api.post('/cards', {
        type: issueType,
        tier: issueTier,
        cardFunction: issueFn,
        nickname: issueNick.trim() || undefined,
        dueDay: parsedDueDay,
        creditLimit: parsedLimit,
      });
      setIssueOpen(false);
      setIssueNick('');
      setIssueLimit('');
      setIssueDueDay('');
      setNotice('Cartão Banco Samsung Brasil S.A. emitido com sucesso.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao emitir cartão.');
    } finally {
      setIssueBusy(false);
    }
  }

  async function handleAddExternal(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    let parsedLimit = 0;
    let parsedDueDay: number | null = null;

    if (extFn !== 'DEBIT') {
      parsedLimit = Number(extLimit.replace(',', '.'));
      parsedDueDay = Number(extDueDay);
      if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
        setError('Informe um limite maior que zero para o cartão externo.');
        return;
      }
      if (!Number.isInteger(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 28) {
        setError('Escolha um dia de vencimento inteiro entre 1 e 28.');
        return;
      }
    }

    const issuer = extIssuer === 'Outro' ? extCustomIssuer.trim() : extIssuer;
    if (!issuer) {
      setError('Informe o nome do banco emissor.');
      return;
    }

    setExtBusy(true);
    try {
      await api.post('/cards/external', {
        issuerName: issuer,
        brand: extBrand,
        cardFunction: extFn,
        nickname: extNick.trim() || undefined,
        holderName: extHolder.trim() || undefined,
        cardNumber: extNumber,
        expirationDate: extExp,
        cvv: extCvv,
        creditLimit: parsedLimit,
        dueDay: parsedDueDay,
      });
      setExtOpen(false);
      setExtNumber('');
      setExtCvv('');
      setExtNick('');
      setExtHolder('');
      setExtCustomIssuer('');
      setExtLimit('');
      setExtDueDay('');
      setNotice(`Cartão ${issuer} adicionado à sua carteira.`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao adicionar cartão externo.');
    } finally {
      setExtBusy(false);
    }
  }

  async function handleToggleReveal(cardId: string) {
    if (revealed[cardId]) {
      clearReveal(cardId);
      return;
    }
    setBusyId(cardId);
    setError('');
    try {
      const res = await api.get<RevealedInfo>(`/cards/${cardId}/reveal-cvv`);
      setRevealed((prev) => ({ ...prev, [cardId]: res.data }));
      if (revealTimersRef.current[cardId]) {
        clearTimeout(revealTimersRef.current[cardId]);
      }
      revealTimersRef.current[cardId] = setTimeout(() => {
        clearReveal(cardId);
      }, 30000);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Não foi possível revelar os dados.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleBlock(card: CardItem) {
    setBusyId(card.id);
    setError('');
    const action = card.status === 'BLOCKED' ? 'unblock' : 'block';
    try {
      await api.patch(`/cards/${card.id}/${action}`);
      if (action === 'block') {
        clearReveal(card.id);
      }
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteCard(card: CardItem) {
    setBusyId(card.id);
    setError('');
    setNotice('');
    try {
      clearReveal(card.id);
      await api.delete(`/cards/${card.id}`);
      setNotice(`Cartão ${card.cardNumberMasked || ''} removido da carteira.`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao remover cartão.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleIssueLounge(e: React.FormEvent) {
    e.preventDefault();
    if (!dpCardId) {
      setError('Selecione um cartão Visa elegível.');
      return;
    }
    setDpBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post('/cards/lounge-passes', {
        cardId: dpCardId,
        airportCode: dpAirport.trim().toUpperCase(),
        loungeName: dpLounge.trim(),
        guestsCount: dpGuests,
      });
      setNotice('Passe Sala VIP DragonPass gerado.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao emitir passe DragonPass.');
    } finally {
      setDpBusy(false);
    }
  }

  async function handleCancelLounge(id: string) {
    setError('');
    try {
      await api.delete(`/cards/lounge-passes/${id}`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao cancelar passe.');
    }
  }

  async function handleCreatePass(e: React.FormEvent) {
    e.preventDefault();
    setPBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post('/wallet/passes', {
        category: pCat,
        title: pTitle.trim() || undefined,
        provider: pProvider.trim() || undefined,
        codeValue: pCode.trim() || undefined,
        subtitle: pSubtitle.trim() || undefined,
        expiresAt: pExpires.trim() || undefined,
        balanceOrPoints: pBalance ? Number(pBalance.replace(',', '.')) : null,
      });
      setPassOpen(false);
      setPTitle('');
      setPProvider('');
      setPCode('');
      setPSubtitle('');
      setPExpires('');
      setPBalance('');
      setNotice('Item adicionado à sua Samsung Wallet.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao adicionar passe.');
    } finally {
      setPBusy(false);
    }
  }

  async function handleDeletePass(id: string) {
    setError('');
    try {
      await api.delete(`/wallet/passes/${id}`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao remover item.');
    }
  }

  async function handleRedeem(optionId: string) {
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>('/wallet/rewards/redeem', {
        optionId,
      });
      setNotice(res.data?.message || 'Resgate concluído.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao resgatar pontos.');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] transition-colors"
          >
            <ArrowLeft size={15} />
            Voltar ao início
          </Link>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)]">
            Carteira Digital
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)]">
            Cartões 999 - Banco Samsung Brasil S.A. (Visa), cartões de outros bancos, DragonPass, Passes e Samsung Rewards.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </header>

      {/* Tabs principais */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('cards')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
            tab === 'cards' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
          }`}
        >
          <CreditCard size={15} />
          Cartões ({cards.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('lounges')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
            tab === 'lounges' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
          }`}
        >
          <Plane size={15} />
          Salas VIP DragonPass ({lounges.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('passes')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
            tab === 'passes' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
          }`}
        >
          <Ticket size={15} />
          Passes &amp; Rewards ({passes.length})
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl sw-alert-success text-[13px]">{notice}</div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ABA 1: CARTÕES */}
      {tab === 'cards' && (
        <section className="space-y-5">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setIssueOpen(true)}
              className="samsung-btn-blue inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
            >
              <Plus size={15} />
              Emitir Cartão Samsung (Visa)
            </button>
            <button
              type="button"
              onClick={() => setExtOpen(true)}
              className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
            >
              <Plus size={15} />
              Adicionar de Outro Banco
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="samsung-card h-80 animate-pulse bg-[var(--sw-surface-muted)]"
                />
              ))}
            </div>
          ) : cards.length === 0 ? (
            <div className="samsung-card p-12 text-center text-[13px] text-[var(--sw-text-muted)]">
              Nenhum cartão na carteira ainda. Emita um Visa do Banco Samsung ou adicione de outro banco.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {cards.map((card) => {
                const info = revealed[card.id];
                const isBlocked = card.status === 'BLOCKED';
                const isCancelled = card.status === 'CANCELLED';
                const isBusy = busyId === card.id;
                const isVirtualSamsung =
                  !card.external && (card.type ?? '').toUpperCase() === 'VIRTUAL';
                const creditLimit = Number(card.creditLimit ?? 0);
                const availableLimit = Number(card.availableLimit ?? creditLimit);
                const annualFee = Number(card.annualFee ?? 0);

                return (
                  <div key={card.id} className="samsung-card p-5 flex flex-col gap-4">
                    <div
                      className={`rounded-2xl p-5 text-white flex flex-col justify-between min-h-[205px] ${cardGradient(
                        card
                      )}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        {card.external ? (
                          <span className="text-[12px] font-extrabold uppercase tracking-wider text-white/95 truncate max-w-[160px]">
                            {card.issuerName || 'Outro Banco'}
                          </span>
                        ) : (
                          <SamsungLogo variant="white" className="h-[13px] w-auto" />
                        )}
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 shrink-0">
                          {card.external
                            ? functionLabel(card.cardFunction)
                            : `${card.type === 'VIRTUAL' ? 'Virtual' : 'Físico'} · ${functionLabel(
                                card.cardFunction
                              )}`}
                        </span>
                      </div>

                      <div className="space-y-1.5 my-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[15px] font-semibold tracking-[0.11em] tabular-nums">
                            {info
                              ? info.cardNumber
                              : card.cardNumberMasked || '•••• •• •••• ••••'}
                          </p>
                          {info?.numberComplete && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(info.cardNumber.replace(/\s+/g, ''), `pan-${card.id}`)
                              }
                              title="Copiar número do cartão"
                              className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer shrink-0"
                            >
                              {copiedId === `pan-${card.id}` ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-white/75 truncate">
                          {card.external
                            ? card.nickname || card.issuerName
                            : `999 - Banco Samsung Brasil S.A. · ${tierLabel(
                                card.tier,
                                false
                              )}`}
                        </p>
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[9px] uppercase tracking-wider text-white/60">
                            Titular
                          </p>
                          <p className="text-[11px] font-semibold truncate">
                            {info?.holderName || card.holderName || 'TITULAR'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] uppercase tracking-wider text-white/60">
                            Val.
                          </p>
                          <p className="text-[11px] font-mono tabular-nums">
                            {info
                              ? info.expirationDate
                              : formatExpiration(card.expirationDate)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] uppercase tracking-wider text-white/60">
                            CVV
                          </p>
                          <p className="text-[11px] font-mono tabular-nums">
                            {info ? info.cvv : '•••'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold px-2.5 py-0.5 rounded-full ${
                          isCancelled
                            ? 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]'
                            : isBlocked
                            ? 'bg-[var(--sw-warning-bg)] text-[var(--sw-warning)]'
                            : 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                        }`}
                      >
                        <ShieldCheck size={12} />
                        {card.status || 'ACTIVE'}
                      </span>
                      <div className="text-right">
                        <span className="font-bold tracking-[0.12em] text-[var(--sw-text)]">
                          {card.brand || 'VISA'}
                        </span>
                        <span className="text-[var(--sw-text-muted)] ml-1.5">
                          {tierLabel(card.tier, card.external)}
                        </span>
                      </div>
                    </div>

                    {creditLimit > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--sw-text-secondary)] bg-[var(--sw-surface-muted)] rounded-xl px-3 py-2 tabular-nums">
                        <span>
                          Limite disp.:{' '}
                          <strong className="text-[var(--sw-text)]">
                            {formatBRL(availableLimit)}
                          </strong>
                          {card.dueDay ? ` · Venc. dia ${card.dueDay}` : ''}
                        </span>
                        {!card.external && card.loungeEligible ? (
                          <span className="text-[var(--sw-blue)] font-semibold">
                            VIP:{' '}
                            {card.loungeQuotaAnnual === -1
                              ? 'Ilimitado'
                              : card.loungeQuotaAnnual === 0
                              ? 'US$ 49'
                              : `${Math.max(
                                  0,
                                  (card.loungeQuotaAnnual ?? 0) -
                                    (card.loungeVisitsUsed ?? 0)
                                )} grátis`}
                          </span>
                        ) : (
                          <span>
                            {annualFee === 0
                              ? 'Anuidade isenta'
                              : `${formatBRL(annualFee)}/ano`}
                          </span>
                        )}
                      </div>
                    )}

                    <Link
                      href={`/cards/${card.id}`}
                      className="w-full py-2 px-3 rounded-full bg-[var(--sw-surface-muted)] hover:bg-[var(--sw-surface-hover)] text-[12px] font-semibold text-[var(--sw-text)] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CreditCard size={13} className="text-[var(--sw-blue)]" />
                      Detalhes, limite e fatura
                    </Link>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || isBlocked || isCancelled}
                        onClick={() => handleToggleReveal(card.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-2 samsung-btn-outline text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                      >
                        {info ? <EyeOff size={13} /> : <Eye size={13} />}
                        {info ? 'Ocultar' : isVirtualSamsung ? 'Ver dados' : 'Ver CVV'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || isCancelled}
                        onClick={() => handleToggleBlock(card)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                          isBlocked ? 'samsung-btn-blue' : 'samsung-btn-primary'
                        }`}
                      >
                        {isBlocked ? <Unlock size={13} /> : <Lock size={13} />}
                        {isBlocked ? 'Ativar' : 'Bloquear'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteCard(card)}
                        title="Remover cartão da carteira"
                        className="p-2.5 rounded-full border border-[var(--sw-border)] text-[var(--sw-danger)] hover:bg-[var(--sw-danger-bg)] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ABA 2: DRAGONPASS / VISA AIRPORT COMPANION */}
      {tab === 'lounges' && (
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="samsung-card lg:col-span-2 p-6 space-y-4 self-start">
            <h2 className="text-[17px] font-bold text-[var(--sw-text)]">
              Emitir Passe DragonPass
            </h2>
            <p className="text-[12px] text-[var(--sw-text-muted)] leading-relaxed">
              Via <strong>Visa Airport Companion</strong>: Infinite tem 4 visitas grátis/ano; Infinite Private é ilimitado com até 2 convidados grátis; Platinum e Signature pagam US$ 49,00/visita.
            </p>

            {eligibleCards.length === 0 ? (
              <div className="p-4 rounded-2xl sw-alert-warning text-[12px]">
                Emita um cartão{' '}
                <strong>
                  Banco Samsung Visa Platinum, Signature, Infinite ou Infinite Private
                </strong>{' '}
                ativo para liberar salas VIP.
              </div>
            ) : (
              <form onSubmit={handleIssueLounge} className="space-y-3.5">
                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                    Cartão Visa elegível
                  </label>
                  <select
                    value={dpCardId}
                    onChange={(e) => setDpCardId(e.target.value)}
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                  >
                    {eligibleCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        Visa {tierLabel(c.tier, false)} · {c.cardNumberMasked}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                      Aeroporto (IATA)
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      required
                      value={dpAirport}
                      onChange={(e) => setDpAirport(e.target.value.toUpperCase())}
                      placeholder="REC"
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                      Convidados
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={dpGuests}
                      onChange={(e) => setDpGuests(Number(e.target.value))}
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                    Sala VIP
                  </label>
                  <input
                    type="text"
                    required
                    value={dpLounge}
                    onChange={(e) => setDpLounge(e.target.value)}
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={dpBusy}
                  className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {dpBusy ? 'Emitindo QR...' : 'Gerar Passe Sala VIP'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-3 space-y-4">
            {lounges.length === 0 ? (
              <div className="samsung-card p-12 text-center text-[13px] text-[var(--sw-text-muted)]">
                Nenhum passe DragonPass emitido ainda.
              </div>
            ) : (
              lounges.map((p) => (
                <div
                  key={p.id}
                  className="samsung-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--sw-blue-soft)] text-[var(--sw-blue)]">
                        {p.airportCode} · Visa {tierLabel(p.cardTier, false)}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          p.complimentary
                            ? 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                            : 'bg-[var(--sw-warning-bg)] text-[var(--sw-warning)]'
                        }`}
                      >
                        {p.complimentary
                          ? 'CORTESIA'
                          : `US$ ${Number(p.feeUsd).toFixed(2)}`}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-bold text-[var(--sw-text)]">
                      {p.loungeName}
                    </h3>
                    <p className="text-[12px] text-[var(--sw-text-secondary)]">
                      Titular + {p.guestsCount}{' '}
                      {p.guestsCount === 1 ? 'convidado' : 'convidados'}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--sw-text-muted)]">
                      {p.qrToken}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCancelLounge(p.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sw-danger)] hover:underline cursor-pointer pt-1"
                    >
                      <Trash2 size={12} /> Cancelar / remover passe
                    </button>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-white border border-[#E5E5E7] shrink-0 self-start">
                    <QRCodeSVG value={p.qrToken} size={86} level="M" />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* ABA 3: PASSES & SAMSUNG REWARDS */}
      {tab === 'passes' && (
        <section className="space-y-6">
          <div className="samsung-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-[var(--sw-blue-soft)] text-[var(--sw-blue)] flex items-center justify-center">
                  <Award size={22} />
                </span>
                <div>
                  <h2 className="text-[17px] font-bold text-[var(--sw-text)]">
                    Samsung Rewards
                  </h2>
                  <p className="text-[12px] text-[var(--sw-text-secondary)]">
                    Ganhe pontos a cada Pix e resgate cashback ou cupons na Galaxy Store.
                  </p>
                </div>
              </div>
              <p className="text-[28px] font-bold text-[var(--sw-blue)] tabular-nums">
                {rewards.points.toLocaleString('pt-BR')}{' '}
                <span className="text-[13px] font-semibold">pts</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {rewards.options.map((opt) => {
                const canRedeem = rewards.points >= opt.pointsCost;
                return (
                  <div
                    key={opt.id}
                    className="rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-[13px] font-bold text-[var(--sw-text)]">
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-[var(--sw-text-secondary)] mt-0.5">
                        {opt.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!canRedeem}
                      onClick={() => handleRedeem(opt.id)}
                      className={`w-full py-2 text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                        canRedeem ? 'samsung-btn-blue' : 'samsung-btn-outline'
                      }`}
                    >
                      <Sparkles size={12} className="inline mr-1" />
                      Trocar por {opt.pointsCost.toLocaleString('pt-BR')} pts
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  'ALL',
                  'TRANSPORT',
                  'COUPON',
                  'LOYALTY',
                  'DIGITAL_ID',
                  'BOARDING_PASS',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPassFilter(cat)}
                  className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${
                    passFilter === cat ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                  }`}
                >
                  {cat === 'ALL' ? 'Todos' : passLabel(cat)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPassOpen(true)}
              className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[12px] font-semibold cursor-pointer"
            >
              <Plus size={15} />
              Adicionar passe / item
            </button>
          </div>

          {filteredPasses.length === 0 ? (
            <div className="samsung-card p-10 text-center text-[13px] text-[var(--sw-text-muted)]">
              Nenhum item nesta categoria. Clique em{' '}
              <strong>Adicionar passe / item</strong> para guardar transporte, cupons, fidelidade, CPF digital ou cartão de embarque.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPasses.map((p) => {
                const Icon = passIcon(p.category);
                return (
                  <div
                    key={p.id}
                    className="samsung-card p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[var(--sw-blue-soft)] text-[var(--sw-blue)] flex items-center justify-center shrink-0">
                          <Icon size={17} />
                        </span>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--sw-blue)]">
                            {passLabel(p.category)}
                          </span>
                          <h3 className="text-[14px] font-bold text-[var(--sw-text)] truncate">
                            {p.title}
                          </h3>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePass(p.id)}
                        title="Remover da carteira"
                        className="p-1.5 rounded-full text-[var(--sw-danger)] hover:bg-[var(--sw-danger-bg)] cursor-pointer shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="rounded-xl bg-[var(--sw-surface-muted)] p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] text-[var(--sw-text-secondary)] truncate">
                          {p.provider}
                        </p>
                        <p className="font-mono text-[13px] font-bold text-[var(--sw-text)] break-all">
                          {p.displayCodeMasked || p.codeValue || '—'}
                        </p>
                        {p.subtitle && (
                          <p className="text-[11px] text-[var(--sw-text-muted)]">
                            {p.subtitle}
                          </p>
                        )}
                      </div>
                      {p.displayCodeMasked && p.category !== 'DIGITAL_ID' && (
                        <div className="p-1.5 rounded-lg bg-white shrink-0">
                          <QRCodeSVG
                            value={p.displayCodeMasked}
                            size={48}
                            level="L"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between text-[11px] text-[var(--sw-text-muted)] tabular-nums">
                      <span>
                        {p.expiresAt ? `Val.: ${p.expiresAt}` : 'Sem vencimento'}
                      </span>
                      {p.balanceOrPoints != null && (
                        <strong className="text-[var(--sw-text)]">
                          {p.category === 'TRANSPORT'
                            ? formatBRL(Number(p.balanceOrPoints))
                            : `${p.balanceOrPoints} pts`}
                        </strong>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* MODAL: EMITIR CARTÃO SAMSUNG (VISA) */}
      {issueOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-lg p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--sw-text)]">
                  Emitir Cartão Banco Samsung
                </h2>
                <p className="text-[12px] text-[var(--sw-text-muted)]">
                  Bandeira Visa · 999 - Banco Samsung Brasil S.A.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleIssueSamsung} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value as 'VIRTUAL' | 'PHYSICAL')}
                  className="sw-input rounded-2xl px-4 py-3 text-[13px]"
                >
                  <option value="VIRTUAL">Virtual</option>
                  <option value="PHYSICAL">Físico</option>
                </select>
                <select
                  value={issueFn}
                  onChange={(e) =>
                    setIssueFn(e.target.value as 'CREDIT' | 'DEBIT' | 'MULTIPLE')
                  }
                  className="sw-input rounded-2xl px-4 py-3 text-[13px]"
                >
                  <option value="CREDIT">Crédito</option>
                  <option value="MULTIPLE">Múltiplo (Créd. + Déb.)</option>
                  <option value="DEBIT">Débito</option>
                </select>
              </div>

              <div className="space-y-2">
                <p className="text-[12px] font-semibold text-[var(--sw-text-secondary)]">
                  Escolha a variante Visa:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {VISA_TIERS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setIssueTier(t.value)}
                      className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                        issueTier === t.value
                          ? 'border-[var(--sw-blue)] bg-[var(--sw-blue-soft)]'
                          : 'border-[var(--sw-border)] bg-[var(--sw-surface-muted)]'
                      }`}
                    >
                      <p className="text-[13px] font-bold text-[var(--sw-text)]">
                        {t.label}
                      </p>
                      <p className="text-[10px] text-[var(--sw-text-secondary)]">
                        Anuidade {t.fee}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--sw-blue)]">
                        {t.lounge}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {issueFn !== 'DEBIT' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--sw-text-secondary)] mb-1 ml-1">
                      Limite desejado (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={issueLimit}
                      onChange={(e) => setIssueLimit(e.target.value)}
                      placeholder="Ex.: 8000"
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--sw-text-secondary)] mb-1 ml-1">
                      Dia de vencimento (1–28)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      required
                      value={issueDueDay}
                      onChange={(e) => setIssueDueDay(e.target.value)}
                      placeholder="Ex.: 10"
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <p className="col-span-2 text-[11px] text-[var(--sw-text-muted)]">
                    Fechamento automático 7 dias antes. Se cair em sábado, domingo ou feriado bancário nacional, vence no próximo dia útil.
                  </p>
                </div>
              )}

              <input
                type="text"
                value={issueNick}
                onChange={(e) => setIssueNick(e.target.value)}
                placeholder="Apelido do cartão (opcional)"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
              />

              <button
                type="submit"
                disabled={issueBusy}
                className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {issueBusy ? 'Emitindo...' : 'Emitir cartão Visa'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CARTÃO DE OUTRO BANCO */}
      {extOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-lg p-7 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--sw-text)]">
                  Adicionar Cartão de Outro Banco
                </h2>
                <p className="text-[12px] text-[var(--sw-text-muted)]">
                  Use apenas números fictícios (armazenados cifrados com AES-256).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExtOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddExternal} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={extIssuer}
                  onChange={(e) => setExtIssuer(e.target.value)}
                  className="sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                >
                  {EXTERNAL_ISSUERS.map((iss) => (
                    <option key={iss} value={iss}>
                      {iss}
                    </option>
                  ))}
                </select>
                <select
                  value={extBrand}
                  onChange={(e) => setExtBrand(e.target.value)}
                  className="sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                >
                  <option value="MASTERCARD">Mastercard</option>
                  <option value="VISA">Visa</option>
                  <option value="ELO">Elo</option>
                  <option value="AMEX">Amex</option>
                  <option value="HIPERCARD">Hipercard</option>
                </select>
              </div>

              {extIssuer === 'Outro' && (
                <input
                  type="text"
                  required
                  value={extCustomIssuer}
                  onChange={(e) => setExtCustomIssuer(e.target.value)}
                  placeholder="Nome do banco emissor"
                  className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={extFn}
                  onChange={(e) =>
                    setExtFn(e.target.value as 'CREDIT' | 'DEBIT' | 'MULTIPLE')
                  }
                  className="sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                >
                  <option value="CREDIT">Crédito</option>
                  <option value="DEBIT">Débito</option>
                  <option value="MULTIPLE">Múltiplo</option>
                </select>
                <input
                  type="text"
                  value={extNick}
                  onChange={(e) => setExtNick(e.target.value)}
                  placeholder="Apelido (ex.: Compras)"
                  className="sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                />
              </div>

              <input
                type="text"
                value={extHolder}
                onChange={(e) => setExtHolder(e.target.value)}
                placeholder="Nome impresso no cartão"
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
              />
              <input
                type="text"
                required
                value={extNumber}
                onChange={(e) => setExtNumber(e.target.value)}
                placeholder="Número (13 a 19 dígitos fictícios)"
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono tabular-nums"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={extExp}
                  onChange={(e) => setExtExp(e.target.value)}
                  placeholder="MM/AA"
                  maxLength={5}
                  className="sw-input rounded-2xl px-3 py-2.5 text-[13px] font-mono"
                />
                <input
                  type="text"
                  required
                  value={extCvv}
                  onChange={(e) => setExtCvv(e.target.value)}
                  placeholder="CVV"
                  maxLength={4}
                  className="sw-input rounded-2xl px-3 py-2.5 text-[13px] font-mono"
                />
              </div>

              {extFn !== 'DEBIT' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--sw-text-secondary)] mb-1 ml-1">
                      Limite desejado (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={extLimit}
                      onChange={(e) => setExtLimit(e.target.value)}
                      placeholder="Ex.: 5000"
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--sw-text-secondary)] mb-1 ml-1">
                      Dia de vencimento (1–28)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      required
                      value={extDueDay}
                      onChange={(e) => setExtDueDay(e.target.value)}
                      placeholder="Ex.: 10"
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums"
                    />
                  </div>
                  <p className="col-span-2 text-[11px] text-[var(--sw-text-muted)]">
                    Fechamento automático 7 dias antes. Se cair em sábado, domingo ou feriado bancário nacional, vence no próximo dia útil.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={extBusy}
                className="w-full samsung-btn-primary py-3 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {extBusy ? 'Adicionando...' : 'Salvar na Carteira'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADICIONAR PASSE */}
      {passOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-[var(--sw-text)]">
                Adicionar à Carteira
              </h2>
              <button
                type="button"
                onClick={() => setPassOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePass} className="space-y-3">
              <select
                value={pCat}
                onChange={(e) =>
                  setPCat(e.target.value as WalletPassItem['category'])
                }
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
              >
                <option value="TRANSPORT">Transporte (VEM / Bilhete Único)</option>
                <option value="COUPON">Cupom de Desconto</option>
                <option value="LOYALTY">Programa de Fidelidade</option>
                <option value="DIGITAL_ID">CPF Digital (automático da conta)</option>
                <option value="BOARDING_PASS">Cartão de Embarque</option>
              </select>

              {pCat !== 'DIGITAL_ID' && (
                <>
                  <input
                    type="text"
                    required
                    value={pTitle}
                    onChange={(e) => setPTitle(e.target.value)}
                    placeholder="Título (ex.: Bilhete Único / Voo LA3412)"
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                  />
                  <input
                    type="text"
                    value={pProvider}
                    onChange={(e) => setPProvider(e.target.value)}
                    placeholder="Emissor / Empresa"
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                  />
                  <input
                    type="text"
                    value={pCode}
                    onChange={(e) => setPCode(e.target.value)}
                    placeholder="Código, número do cartão ou localizador"
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono"
                  />
                </>
              )}

              <input
                type="text"
                value={pSubtitle}
                onChange={(e) => setPSubtitle(e.target.value)}
                placeholder="Detalhe extra (ex.: Assento 14A · Portão B6)"
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={pExpires}
                  onChange={(e) => setPExpires(e.target.value)}
                  placeholder="Validade (opcional)"
                  className="sw-input rounded-2xl px-3 py-2.5 text-[13px]"
                />
                {(pCat === 'TRANSPORT' || pCat === 'LOYALTY') && (
                  <input
                    type="number"
                    step="0.01"
                    value={pBalance}
                    onChange={(e) => setPBalance(e.target.value)}
                    placeholder={pCat === 'TRANSPORT' ? 'Saldo R$' : 'Pontos'}
                    className="sw-input rounded-2xl px-3 py-2.5 text-[13px] tabular-nums"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={pBusy}
                className="w-full samsung-btn-blue py-3 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {pBusy ? 'Salvando...' : 'Adicionar item'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}