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
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Gift,
  Globe,
  IdCard,
  Lock,
  Package,
  Plane,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Ticket,
  TrainFront,
  Trash2,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { VisaLogo } from '@/components/VisaLogo';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';
import { DragonPassCard, DragonPassItem } from '@/components/DragonPassCard';
import { CardTierVisual, cardGradient, minSliderLimit, tierLabel } from '@/lib/cardTiers';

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
  rewardProgram?: string;
  preApprovedLimit?: number;
  creditLimit?: number;
  usedLimit?: number;
  availableLimit?: number;
  annualFee?: number;
  dueDay?: number | null;
  loungeEligible?: boolean;
}

interface DeliveryInfo {
  cardId: string;
  cardNumberMasked: string;
  status: string;
  deliveryStatus: string;
  trackingCode?: string;
  deliveryAddress?: string;
  envelopeCvvHint?: string;
}

interface RevealedInfo {
  cvv: string;
  cardNumber: string;
  expirationDate: string;
}

interface WalletPassItem {
  id: string;
  category: 'TRANSPORT' | 'COUPON' | 'LOYALTY' | 'DIGITAL_ID' | 'BOARDING_PASS';
  title: string;
  provider?: string;
  codeValue?: string | null;
  displayCodeMasked?: string;
  subtitle?: string;
}

interface RewardPointEntry {
  id: string;
  sourceType: string;
  description: string;
  cardLast4?: string | null;
  amountBrl?: number | null;
  points: number;
  createdAt?: string;
}

interface RewardPartner {
  partnerCode: string;
  name: string;
  category: string;
  minPoints: number;
  brlPerPoint: number;
  parityLabel: string;
  settlementSla: string;
  requiredFieldLabel?: string | null;
  requiredFieldPlaceholder?: string | null;
  rulesSummary: string;
}

interface RewardsStatementState {
  pointsBalance: number;
  walletTier: string;
  tierUnlockedBy?: string;
  walletMonthlyTransactions: number;
  walletMaxMonthlyTransactions: number;
  walletPointsPerPurchase: number;
  samsungMonthlyCardSpend?: number;
  silverSpendTarget?: number;
  goldSpendTarget?: number;
  entries: RewardPointEntry[];
  partners: RewardPartner[];
}

interface CampaignGoal {
  code: string;
  label: string;
  targetSpend: number;
  bonusPoints: number;
  cashbackBonus: number;
}

interface CampaignState {
  campaignMonth: string;
  title: string;
  description: string;
  currentMonthSpend: number;
  goals: CampaignGoal[];
  participation?: {
    selectedGoal: string;
    targetSpend: number;
    bonusPoints: number;
    cashbackBonus: number;
    rewardType: string;
    claimed: boolean;
  } | null;
  progressPercent: number;
  achieved: boolean;
  remainingToGoal: number;
}

type MainTab = 'cards' | 'lounges' | 'passes';

const EXTERNAL_ISSUERS = ['Nubank', 'Itaú', 'Bradesco', 'Banco do Brasil', 'Santander', 'Inter', 'C6 Bank', 'Caixa', 'Outro'];

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatExpiration(raw?: string) {
  if (!raw) return '—';
  const m = raw.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1].slice(2)}` : raw;
}

function formatDateTime(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
}

function functionLabel(fn?: string) {
  if (fn === 'DEBIT') return 'Débito';
  if (fn === 'MULTIPLE') return 'Múltiplo';
  return 'Crédito';
}

function deliveryLabel(st?: string) {
  switch (st) {
    case 'IN_PRODUCTION': return 'Em produção';
    case 'SHIPPED': return 'Enviado pela transportadora';
    case 'OUT_FOR_DELIVERY': return 'Saiu para entrega';
    case 'DELIVERED': return 'Entregue · Desbloqueie com CVV';
    default: return 'Ativo';
  }
}

function passIcon(cat: WalletPassItem['category']) {
  switch (cat) {
    case 'TRANSPORT': return TrainFront;
    case 'COUPON': return Tag;
    case 'LOYALTY': return Ticket;
    case 'DIGITAL_ID': return IdCard;
    case 'BOARDING_PASS': return Plane;
  }
}

function passLabel(cat: WalletPassItem['category']) {
  switch (cat) {
    case 'TRANSPORT': return 'Transporte';
    case 'COUPON': return 'Cupom';
    case 'LOYALTY': return 'Fidelidade';
    case 'DIGITAL_ID': return 'CPF Digital';
    case 'BOARDING_PASS': return 'Embarque';
  }
}

export default function CardsPage() {
  const router = useRouter();
  const revealTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [tab, setTab] = useState<MainTab>('cards');
  const [tiers, setTiers] = useState<CardTierVisual[]>([]);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [deliveryMap, setDeliveryMap] = useState<Record<string, DeliveryInfo>>({});
  const [lounges, setLounges] = useState<DragonPassItem[]>([]);
  const [passes, setPasses] = useState<WalletPassItem[]>([]);
  const [rewardsState, setRewardsState] = useState<RewardsStatementState>({
    pointsBalance: 0,
    walletTier: 'Bronze',
    walletMonthlyTransactions: 0,
    walletMaxMonthlyTransactions: 30,
    walletPointsPerPurchase: 10,
    samsungMonthlyCardSpend: 0,
    silverSpendTarget: 1500,
    goldSpendTarget: 5000,
    entries: [],
    partners: [],
  });
  const [campaign, setCampaign] = useState<CampaignState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [revealed, setRevealed] = useState<Record<string, RevealedInfo>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Step-up unificado
  const [stepUpMode, setStepUpMode] = useState<
    | { type: 'reveal'; cardId: string }
    | { type: 'convertRewards' }
    | { type: 'activateDelivery'; cardId: string }
    | { type: 'walletPay'; cardId: string }
    | null
  >(null);
  const [stepUpBusy, setStepUpBusy] = useState(false);
  const [stepUpErr, setStepUpErr] = useState('');

  // Modal Rastreio & Desbloqueio com CVV
  const [trackCardId, setTrackCardId] = useState<string | null>(null);
  const [actLast4, setActLast4] = useState('');
  const [actCvv, setActCvv] = useState('');
  const [actErr, setActErr] = useState('');

  // Modal Pagar com Samsung Wallet (Cartão de Outro Banco)
  const [walletPayCard, setWalletPayCard] = useState<CardItem | null>(null);
  const [wpMerchant, setWpMerchant] = useState('Supermercado Central');
  const [wpChannel, setWpChannel] = useState<'PHYSICAL' | 'ONLINE'>('PHYSICAL');
  const [wpAmount, setWpAmount] = useState('89.90');

  // Modal Converter Pontos Samsung Rewards + Gift Card Uber Result
  const [convertPartner, setConvertPartner] = useState<RewardPartner | null>(null);
  const [convertPts, setConvertPts] = useState('1000');
  const [convertMember, setConvertMember] = useState('');
  const [convertEmail, setConvertEmail] = useState('');
  const [convertPassportName, setConvertPassportName] = useState('');
  const [confirmSameCpf, setConfirmSameCpf] = useState(false);
  const [acceptIrreversible, setAcceptIrreversible] = useState(false);
  const [convertErr, setConvertErr] = useState('');
  const [uberGiftResult, setUberGiftResult] = useState<{ code: string; amountBrl: number; steps: string[] } | null>(null);
  const [copiedUber, setCopiedUber] = useState(false);

  // Desafio Samsung (estilo Bateu, Ganhou)
  const [challengeRewardChoice, setChallengeRewardChoice] = useState<'POINTS' | 'CASHBACK'>('POINTS');

  // Modal Pedir Físico Samsung Visa (com confirmação de endereço de entrega)
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueTier, setIssueTier] = useState('INFINITE');
  const [issueFn, setIssueFn] = useState<'CREDIT' | 'DEBIT' | 'MULTIPLE'>('CREDIT');
  const [issueReward, setIssueReward] = useState<'POINTS' | 'CASHBACK' | 'INVESTBACK'>('POINTS');
  const [issueLimit, setIssueLimit] = useState(12000);
  const [issueDueDay, setIssueDueDay] = useState('10');
  const [issueNick, setIssueNick] = useState('');
  const [issueAddress, setIssueAddress] = useState('Av. Paulista, 1000, Apto 101 · Bela Vista · São Paulo - SP · CEP 01310-100');
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueErr, setIssueErr] = useState('');

  // Modal Cartão de Outro Banco (SEM LIMITE E SEM VENCIMENTO!)
  const [extOpen, setExtOpen] = useState(false);
  const [extIssuer, setExtIssuer] = useState('Nubank');
  const [extCustomIssuer, setExtCustomIssuer] = useState('');
  const [extBrand, setExtBrand] = useState('MASTERCARD');
  const [extFn, setExtFn] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [extNick, setExtNick] = useState('');
  const [extHolder, setExtHolder] = useState('');
  const [extNumber, setExtNumber] = useState('');
  const [extExp, setExtExp] = useState('12/30');
  const [extCvv, setExtCvv] = useState('');
  const [extBusy, setExtBusy] = useState(false);
  const [extErr, setExtErr] = useState('');

  // DragonPass
  const [dpCardId, setDpCardId] = useState('');
  const [dpAirport, setDpAirport] = useState('GRU');
  const [dpLounge, setDpLounge] = useState('Sala VIP Terminal 3 (DragonPass)');
  const [dpGuests, setDpGuests] = useState(0);
  const [currentYear, setCurrentYear] = useState(2026);
  const [dpBusy, setDpBusy] = useState(false);

  // Passes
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
  const [pErr, setPErr] = useState('');

  const selectedTierSpec = useMemo(() => tiers.find((t) => t.tier === issueTier) || tiers[2] || null, [tiers, issueTier]);
  const maxPreApproved = useMemo(() => Math.max(...tiers.map((t) => Number(t.preApprovedLimit || 0)), 150000), [tiers]);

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

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [tRes, cRes, lRes, pRes, rRes, campRes] = await Promise.all([
        api.get<CardTierVisual[]>('/cards/tiers'),
        api.get<CardItem[]>('/cards'),
        api.get<DragonPassItem[]>('/cards/lounge-passes'),
        api.get<WalletPassItem[]>('/wallet/passes'),
        api.get<RewardsStatementState>('/rewards/statement'),
        api.get<CampaignState>('/campaigns/current').catch(() => ({ data: null })),
      ]);
      setTiers(Array.isArray(tRes.data) ? tRes.data : []);
      const cardList = Array.isArray(cRes.data) ? cRes.data : [];
      setCards(cardList);
      setLounges(Array.isArray(lRes.data) ? lRes.data : []);
      setPasses(Array.isArray(pRes.data) ? pRes.data : []);
      if (rRes.data) setRewardsState(rRes.data);
      if (campRes.data) setCampaign(campRes.data);

      // Carrega status de entrega dos cartões Banco Samsung
      const samsungCards = cardList.filter((c) => !c.external);
      const delivEntries = await Promise.all(
        samsungCards.map((c) =>
          api.get<DeliveryInfo>(`/cards/${c.id}/delivery`).then((r) => [c.id, r.data] as const).catch(() => null)
        )
      );
      const map: Record<string, DeliveryInfo> = {};
      for (const e of delivEntries) {
        if (e) map[e[0]] = e[1];
      }
      setDeliveryMap(map);

      const eligible = cardList.filter((c) => c.loungeEligible && c.status === 'ACTIVE');
      setDpCardId((prev) => (prev && eligible.some((c) => c.id === prev) ? prev : eligible[0]?.id ?? ''));
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível sincronizar os itens da carteira.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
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
      Object.values(revealTimersRef.current).forEach((t) => clearTimeout(t));
      revealTimersRef.current = {};
    };
  }, [router]);

  function handleSelectTier(tierCode: string) {
    setIssueTier(tierCode);
    const spec = tiers.find((t) => t.tier === tierCode);
    if (spec) {
      const max = Number(spec.preApprovedLimit);
      const min = minSliderLimit(max);
      setIssueLimit((prev) => Math.min(max, Math.max(min, prev || Math.round(max * 0.6))));
    }
  }

  const eligibleCards = useMemo(() => cards.filter((c) => c.loungeEligible && c.status === 'ACTIVE'), [cards]);
  const filteredPasses = useMemo(() => (passFilter === 'ALL' ? passes : passes.filter((p) => p.category === passFilter)), [passes, passFilter]);

  async function handleIssueSamsung(e: React.FormEvent) {
    e.preventDefault();
    setIssueErr('');
    setNotice('');
    if (!issueAddress.trim() || issueAddress.trim().length < 10) {
      setIssueErr('Confirme o endereço completo de entrega do cartão físico.');
      return;
    }

    let parsedDueDay: number | null = null;
    let parsedLimit = 0;
    if (issueFn !== 'DEBIT') {
      parsedDueDay = Number(issueDueDay);
      parsedLimit = Number(issueLimit);
      const max = Number(selectedTierSpec?.preApprovedLimit ?? 150000);
      const min = minSliderLimit(max);
      if (!Number.isFinite(parsedLimit) || parsedLimit < min || parsedLimit > max) {
        setIssueErr(`Escolha um limite entre ${formatBRL(min)} e ${formatBRL(max)}.`);
        return;
      }
      if (!Number.isInteger(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 28) {
        setIssueErr('Escolha um dia de vencimento entre 1 e 28.');
        return;
      }
    }

    setIssueBusy(true);
    try {
      const created = await api.post<CardItem>('/cards', {
        tier: issueTier,
        cardFunction: issueFn,
        nickname: issueNick.trim() || undefined,
        dueDay: parsedDueDay,
        creditLimit: parsedLimit,
        rewardProgram: issueReward,
      });
      // Dispara envio simulado com código de rastreamento e bloqueio preventivo até chegada!
      if (created.data?.id) {
        const disp = await api.post<{ trackingCode: string }>(`/cards/${created.data.id}/delivery/dispatch`, {
          deliveryAddress: issueAddress.trim(),
        });
        setNotice(
          `Pedido confirmado! Código de rastreio ${disp.data.trackingCode}. O cartão segue bloqueado por segurança até a entrega e confirmação do CVV.`
        );
      }
      setIssueOpen(false);
      setIssueNick('');
      await loadAll();
    } catch (err: any) {
      setIssueErr(err.response?.data?.message || 'Erro ao emitir cartão.');
    } finally {
      setIssueBusy(false);
    }
  }

  async function handleAddExternal(e: React.FormEvent) {
    e.preventDefault();
    setExtErr('');
    const issuer = extIssuer === 'Outro' ? extCustomIssuer.trim() : extIssuer;
    if (!issuer) {
      setExtErr('Informe o nome do banco emissor.');
      return;
    }

    setExtBusy(true);
    try {
      // Sem limite e sem vencimento — cartão externo é apenas para pagamentos via Samsung Wallet!
      await api.post('/cards/external', {
        issuerName: issuer,
        brand: extBrand,
        cardFunction: extFn,
        nickname: extNick.trim() || undefined,
        holderName: extHolder.trim() || undefined,
        cardNumber: extNumber,
        expirationDate: extExp,
        cvv: extCvv,
      });
      setExtOpen(false);
      setExtNumber('');
      setExtCvv('');
      setExtNick('');
      setNotice(`Cartão ${issuer} adicionado à Samsung Wallet para pagamentos por aproximação e online.`);
      await loadAll();
    } catch (err: any) {
      setExtErr(err.response?.data?.message || 'Erro ao cadastrar cartão.');
    } finally {
      setExtBusy(false);
    }
  }

  function handlePrepareConvert(e: React.FormEvent) {
    e.preventDefault();
    setConvertErr('');
    if (!convertPartner) return;
    const pts = Number(convertPts);
    if (!Number.isInteger(pts) || pts < convertPartner.minPoints) {
      setConvertErr(`Mínimo para ${convertPartner.name} é ${convertPartner.minPoints} pontos.`);
      return;
    }
    if (pts > rewardsState.pointsBalance) {
      setConvertErr(`Você possui ${rewardsState.pointsBalance} pontos disponíveis.`);
      return;
    }
    if (convertPartner.category.startsWith('AIRLINE')) {
      if (!confirmSameCpf || !acceptIrreversible) {
        setConvertErr('Confirme que a conta de destino está no seu CPF e que a operação é irreversível.');
        return;
      }
      if (convertPartner.partnerCode === 'SMILES' && convertMember.replace(/\D/g, '').length < 9) {
        setConvertErr('Informe seu Número Smiles com 9 dígitos.');
        return;
      }
      if (convertPartner.partnerCode === 'LATAM_PASS' && !convertEmail.includes('@')) {
        setConvertErr('Informe o e-mail cadastrado no LATAM Pass.');
        return;
      }
      if (convertPartner.partnerCode === 'AZUL' && convertMember.trim().length < 6) {
        setConvertErr('Informe seu número TudoAzul ou CPF cadastrado.');
        return;
      }
      if (convertPartner.partnerCode === 'TAP') {
        if (!/^TP\d{9}$/i.test(convertMember.trim())) {
          setConvertErr('Informe o Número TAP no formato TP + 9 dígitos (ex.: TP123456789).');
          return;
        }
        if (convertPassportName.trim().length < 4) {
          setConvertErr('Informe o nome completo igual ao cadastro/passaporte na TAP.');
          return;
        }
      }
    }
    setStepUpErr('');
    setStepUpMode({ type: 'convertRewards' });
  }

  async function handleConfirmStepUp(creds: { password: string; stoken: string }) {
    if (!stepUpMode) return;
    setStepUpBusy(true);
    setStepUpErr('');
    try {
      if (stepUpMode.type === 'reveal') {
        const res = await api.post<RevealedInfo>(`/cards/${stepUpMode.cardId}/reveal`, creds);
        const id = stepUpMode.cardId;
        setRevealed((prev) => ({ ...prev, [id]: res.data }));
        setStepUpMode(null);
        if (revealTimersRef.current[id]) clearTimeout(revealTimersRef.current[id]);
        revealTimersRef.current[id] = setTimeout(() => clearReveal(id), 30000);
      } else if (stepUpMode.type === 'activateDelivery') {
        const res = await api.post<{ message: string }>(`/cards/${stepUpMode.cardId}/activate-delivery`, {
          last4: actLast4.trim(),
          cvv: actCvv.trim(),
          password: creds.password,
          stoken: creds.stoken,
        });
        setStepUpMode(null);
        setTrackCardId(null);
        setActLast4('');
        setActCvv('');
        setNotice(res.data?.message || 'Cartão físico desbloqueado!');
        await loadAll();
      } else if (stepUpMode.type === 'walletPay') {
        const res = await api.post<{ message: string }>(`/cards/${stepUpMode.cardId}/wallet-pay`, {
          merchantName: wpMerchant.trim(),
          channel: wpChannel,
          amount: Number(wpAmount.replace(',', '.')),
          password: creds.password,
          stoken: creds.stoken,
        });
        setStepUpMode(null);
        setWalletPayCard(null);
        setNotice(res.data?.message || 'Pagamento Samsung Wallet registrado!');
        await loadAll();
      } else if (stepUpMode.type === 'convertRewards' && convertPartner) {
        const res = await api.post<{
          message: string;
          giftCardCode?: string;
          amountBrl?: number;
          redemptionSteps?: string[];
        }>('/rewards/convert', {
          partnerCode: convertPartner.partnerCode,
          points: Number(convertPts),
          memberId: convertMember.trim() || undefined,
          memberEmail: convertEmail.trim() || undefined,
          passportName: convertPassportName.trim() || undefined,
          confirmSameCpf,
          acceptIrreversible,
          password: creds.password,
          stoken: creds.stoken,
        });
        setStepUpMode(null);
        setConvertPartner(null);
        setConvertMember('');
        setConvertEmail('');
        setConvertPassportName('');
        if (res.data?.giftCardCode) {
          setUberGiftResult({
            code: res.data.giftCardCode,
            amountBrl: Number(res.data.amountBrl || 0),
            steps: res.data.redemptionSteps || [],
          });
        } else {
          setNotice(res.data?.message || 'Resgate concluído!');
        }
        await loadAll();
      }
    } catch (err: any) {
      setStepUpErr(err.response?.data?.message || 'Não foi possível autorizar a operação.');
    } finally {
      setStepUpBusy(false);
    }
  }

  async function handleToggleBlock(card: CardItem) {
    setBusyId(card.id);
    const action = card.status === 'BLOCKED' ? 'unblock' : 'block';
    try {
      await api.patch(`/cards/${card.id}/${action}`);
      if (action === 'block') clearReveal(card.id);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteCard(card: CardItem) {
    setBusyId(card.id);
    try {
      clearReveal(card.id);
      await api.delete(`/cards/${card.id}`);
      setNotice(`Cartão ${card.cardNumberMasked || ''} removido.`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao remover cartão.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleIssueLounge(e: React.FormEvent) {
    e.preventDefault();
    if (!dpCardId) return;
    setDpBusy(true);
    try {
      await api.post('/cards/lounge-passes', {
        cardId: dpCardId,
        airportCode: dpAirport.trim().toUpperCase(),
        loungeName: dpLounge.trim(),
        guestsCount: dpGuests,
      });
      setNotice('Passe Sala VIP DragonPass gerado!');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao emitir passe.');
    } finally {
      setDpBusy(false);
    }
  }

  async function handleCancelLounge(id: string) {
    try {
      await api.delete(`/cards/lounge-passes/${id}`);
      await loadAll();
    } catch {}
  }

  async function handleEnrollCampaign(goalCode: string) {
    try {
      await api.post('/campaigns/enroll', { goalCode, rewardType: challengeRewardChoice });
      setNotice('Meta do Desafio Samsung ativada para este mês!');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao selecionar meta.');
    }
  }

  async function handleClaimCampaign() {
    try {
      const res = await api.post<{ message: string }>('/campaigns/claim');
      setNotice(res.data?.message || 'Recompensa resgatada!');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao resgatar bônus.');
    }
  }

  async function handleCreatePass(e: React.FormEvent) {
    e.preventDefault();
    setPBusy(true);
    setPErr('');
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
      setNotice('Item adicionado à sua carteira.');
      await loadAll();
    } catch (err: any) {
      setPErr(err.response?.data?.message || 'Erro ao adicionar passe.');
    } finally {
      setPBusy(false);
    }
  }

  async function handleDeletePass(id: string) {
    try {
      await api.delete(`/wallet/passes/${id}`);
      await loadAll();
    } catch {}
  }

  const sliderMax = Number(selectedTierSpec?.preApprovedLimit ?? 50000);
  const sliderMin = minSliderLimit(sliderMax);
  const trackInfo = trackCardId ? deliveryMap[trackCardId] : null;
  const simulatedConvertBrl =
    convertPartner && Number(convertPartner.brlPerPoint) > 0
      ? Math.max(0, (Number(convertPts) || 0) * Number(convertPartner.brlPerPoint))
      : 0;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Carteira</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Cartões Banco Samsung, cartões de outros bancos para pagamento na Wallet, Salas VIP DragonPass e Samsung Rewards.
          </p>
        </div>
        <button type="button" onClick={loadAll} disabled={loading} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50 self-start sm:self-auto">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('cards')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${tab === 'cards' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <CreditCard size={15} /> Cartões ({cards.length})
        </button>
        <button type="button" onClick={() => setTab('lounges')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${tab === 'lounges' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <Plane size={15} /> Salas VIP DragonPass ({lounges.length})
        </button>
        <button type="button" onClick={() => setTab('passes')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${tab === 'passes' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <Award size={15} /> Samsung Rewards &amp; Desafios ({rewardsState.pointsBalance.toLocaleString('pt-BR')} pts)
        </button>
      </div>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {/* ABA 1: CARTÕES */}
      {tab === 'cards' && (
        <section className="space-y-5">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIssueErr('');
                const spec = tiers.find((t) => t.tier === issueTier) || tiers[2];
                if (spec) setIssueLimit(Math.round(Number(spec.preApprovedLimit) * 0.6));
                setIssueOpen(true);
              }}
              className="samsung-btn-blue inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
            >
              <Plus size={15} /> Pedir Cartão Banco Samsung (Visa)
            </button>
            <button type="button" onClick={() => { setExtErr(''); setExtOpen(true); }} className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer">
              <Plus size={15} /> Adicionar Cartão de Outro Banco
            </button>
          </div>

          {loading ? (
            <div className="samsung-card py-12"><SamsungLoader label="Sincronizando sua carteira..." /></div>
          ) : cards.length === 0 ? (
            <div className="samsung-card p-12 text-center text-[13px] text-(--sw-text-muted)">
              Nenhum cartão na carteira ainda. Peça um cartão Banco Samsung ou cadastre de outro banco para pagar com a Samsung Wallet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {cards.map((card, cardIdx) => {
                const info = revealed[card.id];
                const deliv = deliveryMap[card.id];
                const inDelivery = !card.external && deliv && deliv.deliveryStatus && deliv.deliveryStatus !== 'ACTIVATED';
                const isBlocked = card.status === 'BLOCKED';
                const isCancelled = card.status === 'CANCELLED';
                const isBusy = busyId === card.id;
                const creditLimit = Number(card.creditLimit ?? 0);
                const availableLimit = Number(card.availableLimit ?? creditLimit);

                return (
                  <div key={card.id} className={`samsung-card sw-card-lift sw-card-enter sw-stagger-${(cardIdx % 6) + 1} p-5 flex flex-col gap-4`}>
                    <div className={`rounded-2xl p-5 text-white flex flex-col justify-between min-h-52 ${cardGradient(card)}`}>
                      <div className="flex items-start justify-between gap-2">
                        {card.external ? (
                          <span className="text-[12px] font-extrabold uppercase tracking-wider truncate max-w-40">{card.issuerName}</span>
                        ) : (
                          <SamsungLogo variant="white" className="h-3.5 w-auto" />
                        )}
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 shrink-0">
                          {card.external ? `Wallet · ${functionLabel(card.cardFunction)}` : `Físico · ${functionLabel(card.cardFunction)}`}
                        </span>
                      </div>
                      <div className="space-y-1.5 my-4">
                        <p className="font-mono text-[15px] font-semibold tracking-[0.11em] tabular-nums">{card.cardNumberMasked}</p>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-white/75 truncate">
                          {card.external ? `${card.issuerName} · Pagamento Samsung Wallet` : `Banco Samsung · ${tierLabel(card.tier, false)}`}
                        </p>
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[9px] uppercase text-white/60">Titular</p>
                          <p className="text-[11px] font-semibold truncate">{card.holderName || 'TITULAR'}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] uppercase text-white/60">Val.</p>
                          <p className="text-[11px] font-mono tabular-nums">{info ? info.expirationDate : formatExpiration(card.expirationDate)}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[9px] uppercase text-white/60">CVV</p>
                          <p className="text-[11px] font-mono tabular-nums">{info ? info.cvv : '•••'}</p>
                        </div>
                        {(!card.brand || card.brand.toUpperCase() === 'VISA') && <VisaLogo variant="white" className="h-3.5 w-auto ml-1 mb-0.5" />}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span className={`inline-flex items-center gap-1 font-semibold px-2.5 py-0.5 rounded-full ${
                        inDelivery
                          ? 'bg-(--sw-blue-soft) text-(--sw-blue)'
                          : isCancelled
                          ? 'bg-(--sw-danger-bg) text-(--sw-danger)'
                          : isBlocked
                          ? 'bg-(--sw-warning-bg) text-(--sw-warning)'
                          : 'bg-(--sw-success-bg) text-(--sw-success)'
                      }`}>
                        {inDelivery ? <Package size={12} /> : <ShieldCheck size={12} />}
                        {inDelivery ? deliveryLabel(deliv.deliveryStatus) : card.status || 'ACTIVE'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(!card.brand || card.brand.toUpperCase() === 'VISA') ? <VisaLogo className="h-3 w-auto" /> : <span className="font-bold text-(--sw-text)">{card.brand}</span>}
                        <span className="text-(--sw-text-muted)">{card.external ? card.issuerName : tierLabel(card.tier, false)}</span>
                      </div>
                    </div>

                    {card.external ? (
                      <div className="space-y-2">
                        <p className="text-[11px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-xl px-3 py-2">
                          Cadastrado para pagamentos presenciais (NFC) e online via Samsung Wallet. Limite e fatura são geridos no app do {card.issuerName}.
                        </p>
                        <button
                          type="button"
                          disabled={isBlocked || isCancelled}
                          onClick={() => setWalletPayCard(card)}
                          className="w-full samsung-btn-blue py-2 text-[12px] font-semibold cursor-pointer disabled:opacity-40"
                        >
                          Pagar via Samsung Wallet
                        </button>
                      </div>
                    ) : (
                      <>
                        {inDelivery && (
                          <button
                            type="button"
                            onClick={() => { setActErr(''); setActLast4(''); setActCvv(''); setTrackCardId(card.id); }}
                            className="w-full py-2 px-3 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Package size={13} />
                            {deliv.deliveryStatus === 'DELIVERED' ? 'Desbloquear cartão recebido (CVV)' : `Rastrear envio (${deliv.trackingCode})`}
                          </button>
                        )}

                        {creditLimit > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-(--sw-text-secondary) bg-(--sw-surface-muted) rounded-xl px-3 py-2 tabular-nums">
                            <span>
                              Disp.: <strong className={availableLimit < 0 ? 'text-(--sw-danger)' : 'text-(--sw-text)'}>{formatBRL(availableLimit)}</strong>
                              {card.dueDay ? ` · Venc. dia ${card.dueDay}` : ''}
                            </span>
                          </div>
                        )}

                        <Link href={`/cards/${card.id}`} className="w-full py-2 px-3 rounded-full bg-(--sw-surface-muted) hover:bg-(--sw-surface-hover) text-[12px] font-semibold text-(--sw-text) flex items-center justify-center gap-1.5 transition-colors">
                          <CreditCard size={13} className="text-(--sw-blue)" /> Detalhes, virtuais, limite e fatura
                        </Link>
                      </>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || isCancelled || Boolean(inDelivery)}
                        onClick={() => handleToggleBlock(card)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-[12px] font-semibold cursor-pointer disabled:opacity-40 ${isBlocked ? 'samsung-btn-blue' : 'samsung-btn-primary'}`}
                      >
                        {isBlocked ? <Unlock size={13} /> : <Lock size={13} />} {isBlocked ? 'Desbloquear cartão' : 'Bloquear temporariamente'}
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => handleDeleteCard(card)} className="p-2.5 rounded-full border border-(--sw-border) text-(--sw-danger) hover:bg-(--sw-danger-bg) cursor-pointer disabled:opacity-40" title="Remover cartão">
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

      {/* ABA 2: DRAGONPASS REALISTA */}
      {tab === 'lounges' && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="samsung-card xl:col-span-4 p-6 space-y-4 self-start">
            <h2 className="text-[17px] font-bold text-(--sw-text)">Gerar Passe Sala VIP</h2>
            <p className="text-[12px] text-(--sw-text-secondary) leading-relaxed">
              Emita seu passe digital DragonPass vinculado ao seu cartão Visa pelo Visa Airport Companion. Válido até 31/12/{currentYear}.
            </p>
            {eligibleCards.length === 0 ? (
              <div className="p-4 rounded-2xl sw-alert-warning text-[12px]">
                Ative um cartão físico Visa Platinum, Signature, Infinite ou Infinite Private para emitir passes de Sala VIP.
              </div>
            ) : (
              <form onSubmit={handleIssueLounge} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Cartão elegível</label>
                  <select value={dpCardId} onChange={(e) => setDpCardId(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                    {eligibleCards.map((c) => <option key={c.id} value={c.id}>Visa {tierLabel(c.tier, false)} · {c.cardNumberMasked}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Aeroporto (IATA)</label>
                    <select value={dpAirport} onChange={(e) => setDpAirport(e.target.value)} className="w-full sw-input rounded-2xl px-3 py-2.5 text-[13px] font-mono">
                      <option value="GRU">GRU · Guarulhos</option>
                      <option value="CGH">CGH · Congonhas</option>
                      <option value="GIG">GIG · Galeão</option>
                      <option value="BSB">BSB · Brasília</option>
                      <option value="CNF">CNF · Confins</option>
                      <option value="LIS">LIS · Lisboa</option>
                      <option value="MIA">MIA · Miami</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Convidados</label>
                    <input type="number" min={0} max={5} value={dpGuests} onChange={(e) => setDpGuests(Number(e.target.value))} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Sala VIP</label>
                  <input type="text" required value={dpLounge} onChange={(e) => setDpLounge(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                </div>
                <button type="submit" disabled={dpBusy} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
                  {dpBusy ? 'Emitindo passe...' : 'Gerar Passe DragonPass'}
                </button>
              </form>
            )}
          </div>

          <div className="xl:col-span-8 space-y-4">
            {lounges.length === 0 ? (
              <div className="samsung-card p-12 text-center text-[13px] text-(--sw-text-muted)">
                Nenhum passe DragonPass ativo. Emita ao lado para apresentar na recepção da Sala VIP.
              </div>
            ) : (
              <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
                {lounges.map((p) => {
                  const refCard = cards.find((c) => c.id === p.cardId);
                  return (
                    <DragonPassCard
                      key={p.id}
                      pass={p}
                      holderName={refCard?.holderName || 'TITULAR'}
                      cardMasked={refCard?.cardNumberMasked}
                      onCancel={handleCancelLounge}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ABA 3: SAMSUNG REWARDS + DESAFIO SAMSUNG (BATEU GANHOU) + PASSES */}
      {tab === 'passes' && (
        <section className="space-y-6">
          {/* NÍVEL SAMSUNG REWARDS (BRONZE / PRATA / OURO) + SALDO */}
          <div className="samsung-card p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
                  <Award size={22} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[19px] font-bold text-(--sw-text)">Samsung Rewards</h2>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                      Nível {rewardsState.walletTier}
                    </span>
                  </div>
                  <p className="text-[12px] text-(--sw-text-secondary)">
                    Pagamentos com cartões de outros bancos na Wallet acumulam {rewardsState.walletPointsPerPurchase} pts/compra (Bronze 10 · Prata 20 · Ouro 30, até 30 compras/mês). Cartões Banco Samsung acumulam conforme categoria.
                  </p>
                </div>
              </div>
              <div className="text-left lg:text-right shrink-0">
                <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Saldo disponível</p>
                <p className="text-[30px] font-extrabold text-(--sw-blue) tabular-nums">
                  {rewardsState.pointsBalance.toLocaleString('pt-BR')} <span className="text-[13px] font-semibold">pts</span>
                </p>
              </div>
            </div>

            {/* Progresso mensal Bronze -> Prata -> Ouro (DUPLO CRITÉRIO: QUALQUER UM AVANÇA!) */}
            <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="font-bold text-(--sw-text)">
                  Evolução de nível no mês (atinja qualquer um dos dois critérios)
                </span>
                <span className="text-(--sw-blue) font-semibold">
                  Nível atual: {rewardsState.walletTier} ({rewardsState.walletPointsPerPurchase} pts/compra Wallet)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 tabular-nums">
                {/* Critério 1: Quantidade de compras via Samsung Wallet */}
                <div className="rounded-xl bg-(--sw-surface) border border-(--sw-border) p-3.5 space-y-2">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold text-(--sw-text)">
                      1. Compras na Samsung Wallet: {rewardsState.walletMonthlyTransactions}/{rewardsState.walletMaxMonthlyTransactions}
                    </span>
                    <span className="text-[10.5px] text-(--sw-text-muted)">Prata: 11 · Ouro: 21</span>
                  </div>
                  <div className="h-2 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                    <div
                      className="h-full rounded-full bg-(--sw-blue) sw-bar-grow"
                      style={{ width: `${Math.min(100, (rewardsState.walletMonthlyTransactions / 21) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Critério 2: Volume de gastos nos cartões Banco Samsung no mês */}
                <div className="rounded-xl bg-(--sw-surface) border border-(--sw-border) p-3.5 space-y-2">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold text-(--sw-text)">
                      2. Gastos nos cartões Banco Samsung: {formatBRL(Number(rewardsState.samsungMonthlyCardSpend || 0))}
                    </span>
                    <span className="text-[10.5px] text-(--sw-text-muted)">
                      Prata: {formatBRL(Number(rewardsState.silverSpendTarget || 1500))} · Ouro: {formatBRL(Number(rewardsState.goldSpendTarget || 5000))}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                    <div
                      className="h-full rounded-full bg-(--sw-success) sw-bar-grow"
                      style={{
                        width: `${Math.min(
                          100,
                          (Number(rewardsState.samsungMonthlyCardSpend || 0) / Number(rewardsState.goldSpendTarget || 5000)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* PARCEIROS DE RESGATE (UBER, CASHBACK, SMILES, LATAM, AZUL, TAP) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {rewardsState.partners.map((partner) => (
                <div key={partner.partnerCode} className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-bold text-(--sw-text)">{partner.name}</p>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-(--sw-surface) text-(--sw-text-secondary)">
                        {partner.settlementSla}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-(--sw-text-secondary)">{partner.parityLabel}</p>
                    <p className="text-[10.5px] text-(--sw-text-muted)">A partir de {partner.minPoints.toLocaleString('pt-BR')} pts</p>
                  </div>
                  <button
                    type="button"
                    disabled={rewardsState.pointsBalance < partner.minPoints}
                    onClick={() => {
                      setConvertErr('');
                      setConfirmSameCpf(false);
                      setAcceptIrreversible(false);
                      setConvertPts(String(Math.max(partner.minPoints, Math.min(rewardsState.pointsBalance, partner.minPoints))));
                      setConvertPartner(partner);
                    }}
                    className={`w-full py-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-40 ${
                      rewardsState.pointsBalance >= partner.minPoints ? 'samsung-btn-blue' : 'samsung-btn-outline'
                    }`}
                  >
                    <Sparkles size={12} className="inline mr-1" /> Resgatar / Transferir
                  </button>
                </div>
              ))}
            </div>

            {/* PROMOÇÃO DESAFIO SAMSUNG (INSPIRADO EM BATEU, GANHOU) */}
            {campaign && (
              <div className="rounded-2xl border border-(--sw-blue)/30 bg-(--sw-blue-soft)/40 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Trophy size={20} className="text-(--sw-blue)" />
                    <div>
                      <h3 className="text-[15.5px] font-bold text-(--sw-text)">{campaign.title}</h3>
                      <p className="text-[12px] text-(--sw-text-secondary)">{campaign.description}</p>
                    </div>
                  </div>
                  <div className="inline-flex gap-1 bg-(--sw-surface) p-1 rounded-full self-start">
                    <button type="button" onClick={() => setChallengeRewardChoice('POINTS')} className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${challengeRewardChoice === 'POINTS' ? 'bg-(--sw-blue) text-white' : 'text-(--sw-text-secondary)'}`}>
                      Pontos Extras
                    </button>
                    <button type="button" onClick={() => setChallengeRewardChoice('CASHBACK')} className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${challengeRewardChoice === 'CASHBACK' ? 'bg-(--sw-blue) text-white' : 'text-(--sw-text-secondary)'}`}>
                      Cashback
                    </button>
                  </div>
                </div>

                {campaign.participation && (
                  <div className="rounded-2xl bg-(--sw-surface) p-4 space-y-2 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                      <span>
                        Gastos acumulados no mês: <strong>{formatBRL(campaign.currentMonthSpend)}</strong> de{' '}
                        <strong>{formatBRL(campaign.participation.targetSpend)}</strong>
                      </span>
                      <span className="font-bold text-(--sw-blue)">{campaign.progressPercent}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                      <div className="h-full rounded-full bg-(--sw-blue)" style={{ width: `${campaign.progressPercent}%` }} />
                    </div>
                    {campaign.achieved && !campaign.participation.claimed && (
                      <button type="button" onClick={handleClaimCampaign} className="samsung-btn-blue px-5 py-2 text-[12px] font-semibold cursor-pointer mt-1">
                        Meta batida! Resgatar bônus agora
                      </button>
                    )}
                    {campaign.participation.claimed && (
                      <p className="text-[12px] font-bold text-(--sw-success)">Bônus deste mês já resgatado!</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
                  {campaign.goals.map((g) => {
                    const isSelected = campaign.participation?.selectedGoal === g.code;
                    return (
                      <div key={g.code} className={`rounded-2xl border p-4 bg-(--sw-surface) flex flex-col justify-between gap-3 ${isSelected ? 'border-(--sw-blue) ring-2 ring-(--sw-blue)/20' : 'border-(--sw-border)'}`}>
                        <div>
                          <p className="text-[11px] font-bold uppercase text-(--sw-blue)">{g.label}</p>
                          <p className="text-[18px] font-extrabold text-(--sw-text) mt-0.5">{formatBRL(g.targetSpend)}</p>
                          <p className="text-[12px] text-(--sw-text-secondary) mt-1">
                            Prêmio: <strong>{challengeRewardChoice === 'CASHBACK' ? formatBRL(g.cashbackBonus) : `+${g.bonusPoints.toLocaleString('pt-BR')} pts`}</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(campaign.participation?.claimed)}
                          onClick={() => handleEnrollCampaign(g.code)}
                          className={`w-full py-2 text-[11.5px] font-semibold cursor-pointer disabled:opacity-40 ${isSelected ? 'samsung-btn-outline' : 'samsung-btn-blue'}`}
                        >
                          {isSelected ? 'Meta selecionada' : 'Escolher esta meta'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* EXTRATO DE PONTOS */}
            <div className="space-y-3 pt-2 border-t border-(--sw-border)">
              <h3 className="text-[14px] font-bold text-(--sw-text)">Extrato de Pontos Samsung Rewards</h3>
              {rewardsState.entries.length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-2xl p-6 text-center">
                  Nenhuma movimentação de pontos ainda.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-(--sw-border)">
                  <table className="w-full text-left text-[12.5px] border-collapse">
                    <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[10.5px] uppercase text-(--sw-text-muted)">
                      <tr>
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4">Descrição</th>
                        <th className="py-3 px-3">Cartão</th>
                        <th className="py-3 px-3 text-right">Valor Ref.</th>
                        <th className="py-3 px-4 text-right">Pontos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-(--sw-border)">
                      {rewardsState.entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-3 px-4 text-(--sw-text-muted) tabular-nums whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                          <td className="py-3 px-4 font-semibold text-(--sw-text)">{entry.description}</td>
                          <td className="py-3 px-3 font-mono text-[11px] text-(--sw-text-secondary)">{entry.cardLast4 ? `Final ${entry.cardLast4}` : '—'}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-(--sw-text-secondary)">{entry.amountBrl ? formatBRL(Number(entry.amountBrl)) : '—'}</td>
                          <td className={`py-3 px-4 text-right font-bold tabular-nums ${entry.points >= 0 ? 'text-(--sw-success)' : 'text-(--sw-danger)'}`}>
                            {entry.points >= 0 ? `+${entry.points}` : entry.points} pts
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* PASSES DIGITAIS */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'TRANSPORT', 'COUPON', 'LOYALTY', 'DIGITAL_ID', 'BOARDING_PASS'] as const).map((c) => (
                <button key={c} type="button" onClick={() => setPassFilter(c)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${passFilter === c ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                  {c === 'ALL' ? 'Todos os passes' : passLabel(c)}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { setPErr(''); setPassOpen(true); }} className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[12px] font-semibold cursor-pointer">
              <Plus size={15} /> Adicionar passe
            </button>
          </div>

          {filteredPasses.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {filteredPasses.map((p) => {
                const Icon = passIcon(p.category);
                return (
                  <div key={p.id} className="samsung-card sw-card-lift p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0"><Icon size={17} /></span>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-(--sw-blue)">{passLabel(p.category)}</span>
                          <h3 className="text-[14px] font-bold text-(--sw-text) truncate">{p.title}</h3>
                        </div>
                      </div>
                      <button type="button" onClick={() => handleDeletePass(p.id)} className="p-1.5 rounded-full text-(--sw-danger) hover:bg-(--sw-danger-bg) cursor-pointer shrink-0"><Trash2 size={14} /></button>
                    </div>
                    <div className="rounded-xl bg-(--sw-surface-muted) p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-(--sw-text-secondary) truncate">{p.provider}</p>
                        <p className="font-mono text-[13px] font-bold text-(--sw-text) break-all">{p.displayCodeMasked || p.codeValue || '—'}</p>
                      </div>
                      {p.displayCodeMasked && p.category !== 'DIGITAL_ID' && (
                        <div className="p-1.5 rounded-lg bg-white shrink-0"><QRCodeSVG value={p.displayCodeMasked} size={46} level="L" /></div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* MODAL RASTREIO & DESBLOQUEIO DE CARTÃO FÍSICO RECEBIDO COM CVV */}
      {trackCardId && trackInfo && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-6 sm:p-7 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[11px] font-bold text-(--sw-blue)">Rastreio {trackInfo.trackingCode}</p>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Entrega do cartão físico</h2>
                <p className="text-[12px] text-(--sw-text-muted)">{trackInfo.deliveryAddress}</p>
              </div>
              <button type="button" onClick={() => setTrackCardId(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            <div className="space-y-2 text-[12px]">
              {[
                { key: 'IN_PRODUCTION', label: '1. Cartão em produção' },
                { key: 'SHIPPED', label: '2. Postado na transportadora' },
                { key: 'OUT_FOR_DELIVERY', label: '3. Saiu para entrega no endereço' },
                { key: 'DELIVERED', label: '4. Entregue — pronto para desbloqueio' },
              ].map((st, idx) => {
                const order = ['IN_PRODUCTION', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'ACTIVATED'];
                const currIdx = order.indexOf(trackInfo.deliveryStatus);
                const done = currIdx >= idx;
                return (
                  <div key={st.key} className={`px-3.5 py-2.5 rounded-xl flex items-center justify-between ${done ? 'bg-(--sw-blue-soft) text-(--sw-blue) font-bold' : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'}`}>
                    <span>{st.label}</span>
                    {done && <Check size={14} />}
                  </div>
                );
              })}
            </div>

            {trackInfo.deliveryStatus === 'DELIVERED' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActErr('');
                  if (actLast4.length !== 4 || actCvv.length < 3) {
                    setActErr('Informe os 4 últimos dígitos e o CVV impresso no verso do cartão.');
                    return;
                  }
                  setStepUpErr('');
                  setStepUpMode({ type: 'activateDelivery', cardId: trackCardId });
                }}
                className="space-y-3 pt-2 border-t border-(--sw-border)"
              >
                <p className="text-[12px] font-bold text-(--sw-text)">Confirmar recebimento e desbloquear</p>
                {trackInfo.envelopeCvvHint && (
                  <p className="text-[11px] bg-(--sw-surface-muted) rounded-xl p-2.5 text-(--sw-text-secondary) font-mono">
                    Dados impressos no cartão recebido: {trackInfo.cardNumberMasked} · CVV {trackInfo.envelopeCvvHint}
                  </p>
                )}
                {actErr && <div className="p-2.5 rounded-xl sw-alert-danger text-[12px]">{actErr}</div>}
                <div className="grid grid-cols-2 gap-3">
                  <input type="text" maxLength={4} required value={actLast4} onChange={(e) => setActLast4(e.target.value.replace(/\D/g, ''))} placeholder="4 últimos dígitos" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono" />
                  <input type="text" maxLength={4} required value={actCvv} onChange={(e) => setActCvv(e.target.value.replace(/\D/g, ''))} placeholder="CVV (verso)" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono" />
                </div>
                <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                  Desbloquear cartão
                </button>
              </form>
            ) : (
              <p className="text-[12px] text-(--sw-text-secondary) bg-(--sw-surface-muted) rounded-xl p-3">
                Por segurança, o desbloqueio com o CVV é liberado automaticamente assim que a transportadora confirmar a entrega no endereço cadastrado.
              </p>
            )}
          </div>
        </div>
      )}

      {/* MODAL PAGAR VIA SAMSUNG WALLET (CARTÃO DE OUTRO BANCO) */}
      {walletPayCard && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-6 sm:p-7 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Pagar via Samsung Wallet</h2>
                <p className="text-[12px] text-(--sw-text-muted)">{walletPayCard.issuerName} · {walletPayCard.cardNumberMasked}</p>
              </div>
              <button type="button" onClick={() => setWalletPayCard(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setStepUpErr('');
                setStepUpMode({ type: 'walletPay', cardId: walletPayCard.id });
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setWpChannel('PHYSICAL')} className={`py-2 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${wpChannel === 'PHYSICAL' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                  <Store size={14} /> Aproximação (NFC)
                </button>
                <button type="button" onClick={() => setWpChannel('ONLINE')} className={`py-2 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${wpChannel === 'ONLINE' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                  <Globe size={14} /> Site / App Online
                </button>
              </div>
              <input type="text" required value={wpMerchant} onChange={(e) => setWpMerchant(e.target.value)} placeholder="Estabelecimento" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              <input type="number" step="0.01" min="0.01" required value={wpAmount} onChange={(e) => setWpAmount(e.target.value)} placeholder="Valor R$" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[14px] font-bold tabular-nums" />
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Pagar agora
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RESGATE / TRANSFERÊNCIA REWARDS (SIMULAÇÃO LIVE + REQUISITOS REAIS DE MILHAS) */}
      {convertPartner && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-6 sm:p-7 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">{convertPartner.name}</h2>
                <p className="text-[12px] text-(--sw-text-muted)">{convertPartner.parityLabel} · {convertPartner.settlementSla}</p>
              </div>
              <button type="button" onClick={() => setConvertPartner(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            {convertErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{convertErr}</div>}

            <form onSubmit={handlePrepareConvert} className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">
                  Pontos a utilizar (disponível: {rewardsState.pointsBalance.toLocaleString('pt-BR')} pts)
                </label>
                <input
                  type="number"
                  min={convertPartner.minPoints}
                  max={rewardsState.pointsBalance}
                  step="100"
                  required
                  value={convertPts}
                  onChange={(e) => setConvertPts(e.target.value)}
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[16px] font-bold tabular-nums"
                />
              </div>

              {/* Simulação em tempo real para Uber e Cashback */}
              {simulatedConvertBrl > 0 && (
                <div className="rounded-2xl bg-(--sw-blue-soft) text-(--sw-blue) p-4 flex items-center justify-between tabular-nums">
                  <span className="text-[12px] font-semibold">
                    {convertPartner.partnerCode === 'UBER' ? 'Valor do Gift Card Uber:' : 'Valor creditado em conta:'}
                  </span>
                  <strong className="text-[20px] font-extrabold">{formatBRL(simulatedConvertBrl)}</strong>
                </div>
              )}

              {/* Campos específicos exigidos por cada programa aéreo */}
              {convertPartner.partnerCode === 'SMILES' && (
                <input type="text" required value={convertMember} onChange={(e) => setConvertMember(e.target.value.replace(/\D/g, ''))} maxLength={12} placeholder="Número Smiles (9 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
              )}
              {convertPartner.partnerCode === 'LATAM_PASS' && (
                <input type="email" required value={convertEmail} onChange={(e) => setConvertEmail(e.target.value)} placeholder="E-mail cadastrado no LATAM Pass" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              )}
              {convertPartner.partnerCode === 'AZUL' && (
                <input type="text" required value={convertMember} onChange={(e) => setConvertMember(e.target.value)} placeholder="Número TudoAzul ou CPF cadastrado" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
              )}
              {convertPartner.partnerCode === 'TAP' && (
                <>
                  <input type="text" required value={convertMember} onChange={(e) => setConvertMember(e.target.value.toUpperCase())} placeholder="Número TAP Miles&Go (ex.: TP123456789)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono uppercase" />
                  <input type="text" required value={convertPassportName} onChange={(e) => setConvertPassportName(e.target.value)} placeholder="Nome completo (igual ao passaporte/cadastro TAP)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                </>
              )}

              <p className="text-[11.5px] text-(--sw-text-secondary) bg-(--sw-surface-muted) rounded-xl p-3">
                {convertPartner.rulesSummary}
              </p>

              {convertPartner.category.startsWith('AIRLINE') && (
                <div className="space-y-2 text-[11.5px] text-(--sw-text)">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={confirmSameCpf} onChange={(e) => setConfirmSameCpf(e.target.checked)} className="mt-0.5" />
                    <span>Confirmo que a conta de destino está ativa no mesmo CPF do titular.</span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={acceptIrreversible} onChange={(e) => setAcceptIrreversible(e.target.checked)} className="mt-0.5" />
                    <span>Estou ciente de que a transferência de pontos é definitiva e não pode ser estornada.</span>
                  </label>
                </div>
              )}

              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Confirmar resgate
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL GIFT CARD UBER GERADO (CÓDIGO + PASSO A PASSO OFICIAL) */}
      {uberGiftResult && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-6 sm:p-7 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift size={20} className="text-(--sw-blue)" />
                <h2 className="text-[19px] font-bold text-(--sw-text)">Gift Card Uber Gerado</h2>
              </div>
              <button type="button" onClick={() => setUberGiftResult(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            <div className="rounded-2xl bg-[#111827] text-white p-5 space-y-3 text-center">
              <p className="text-[11px] uppercase tracking-wider text-white/70">Crédito Uber Cash</p>
              <p className="text-[28px] font-extrabold tabular-nums">{formatBRL(uberGiftResult.amountBrl)}</p>
              <div className="bg-white/10 rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-mono text-[16px] font-bold tracking-[0.14em]">{uberGiftResult.code}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(uberGiftResult.code);
                    setCopiedUber(true);
                    setTimeout(() => setCopiedUber(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-full bg-white text-[#111827] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedUber ? <Check size={12} /> : <Copy size={12} />} {copiedUber ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>

            <div className="space-y-2 text-[12px] text-(--sw-text-secondary)">
              <p className="font-bold text-(--sw-text)">Como cadastrar no aplicativo da Uber:</p>
              <ol className="list-decimal pl-5 space-y-1">
                {uberGiftResult.steps.map((s, idx) => <li key={idx}>{s}</li>)}
              </ol>
            </div>

            <button type="button" onClick={() => setUberGiftResult(null)} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
              Concluir
            </button>
          </div>
        </div>
      )}

      {/* MODAL PEDIR CARTÃO FÍSICO SAMSUNG (COM CONFIRMAÇÃO DE ENDEREÇO DE ENTREGA) */}
      {issueOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-2xl p-6 sm:p-7 space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Pedir Cartão Banco Samsung</h2>
                <p className="text-[12px] text-(--sw-text-muted)">O cartão é enviado bloqueado e desbloqueado na chegada com o CVV.</p>
              </div>
              <button type="button" onClick={() => setIssueOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {issueErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{issueErr}</div>}

            <form onSubmit={handleIssueSamsung} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {tiers.map((t) => {
                  const pct = Math.max(8, Math.round((Number(t.preApprovedLimit) / maxPreApproved) * 100));
                  return (
                    <button key={t.tier} type="button" onClick={() => handleSelectTier(t.tier)} className={`text-left rounded-2xl border p-3 cursor-pointer space-y-2 ${issueTier === t.tier ? 'border-(--sw-blue) ring-2 ring-(--sw-blue)/25 bg-(--sw-surface)' : 'border-(--sw-border) bg-(--sw-surface-muted)'}`}>
                      <div className={`rounded-xl p-2.5 text-white flex items-center justify-between ${cardGradient({ tier: t.tier })}`}>
                        <SamsungLogo variant="white" className="h-2.5 w-auto" />
                        <VisaLogo variant="white" className="h-2.5 w-auto" />
                      </div>
                      <div>
                        <p className="text-[12px] font-bold text-(--sw-text)">{t.label}</p>
                        <p className="text-[10px] text-(--sw-text-secondary) tabular-nums">Limite até <strong>{formatBRL(Number(t.preApprovedLimit))}</strong></p>
                      </div>
                      <div className="h-1.5 rounded-full bg-(--sw-border) overflow-hidden">
                        <div className="h-full rounded-full bg-(--sw-blue)" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedTierSpec && (
                <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-2">
                  <p className="text-[12px] font-bold text-(--sw-text)">Benefícios {selectedTierSpec.label}</p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-(--sw-text-secondary)">
                    {selectedTierSpec.visaBenefits.map((b, i) => (
                      <li key={i} className="flex items-start gap-1.5"><Check size={12} className="text-(--sw-success) shrink-0 mt-0.5" /><span>{b}</span></li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={issueFn} onChange={(e) => setIssueFn(e.target.value as any)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  <option value="CREDIT">Crédito</option>
                  <option value="MULTIPLE">Múltiplo (Crédito + Débito)</option>
                  <option value="DEBIT">Débito</option>
                </select>
                <select value={issueReward} onChange={(e) => setIssueReward(e.target.value as any)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  <option value="POINTS">Pontos Samsung Rewards ({selectedTierSpec?.pointsPerUsd ?? 1.6} pts/US$)</option>
                  <option value="CASHBACK">Cashback ({((selectedTierSpec?.cashbackRate ?? 0.01) * 100).toFixed(2)}%)</option>
                  <option value="INVESTBACK">Investback ({((selectedTierSpec?.investbackRate ?? 0.012) * 100).toFixed(2)}%)</option>
                </select>
              </div>

              {issueFn !== 'DEBIT' && (
                <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-(--sw-text-secondary)">Limite escolhido</span>
                    <span className="text-[18px] font-bold text-(--sw-blue) tabular-nums">{formatBRL(issueLimit)}</span>
                  </div>
                  <input type="range" min={sliderMin} max={sliderMax} step={50} value={Math.min(sliderMax, Math.max(sliderMin, issueLimit))} onChange={(e) => setIssueLimit(Number(e.target.value))} className="sw-slider" />
                  <div className="grid grid-cols-2 gap-3">
                    <input type="number" min={sliderMin} max={sliderMax} step="1" required value={issueLimit} onChange={(e) => setIssueLimit(Number(e.target.value))} className="sw-input rounded-2xl px-3.5 py-2 text-[13px] tabular-nums" />
                    <input type="number" min={1} max={28} required value={issueDueDay} onChange={(e) => setIssueDueDay(e.target.value)} placeholder="Vencimento (1–28)" className="sw-input rounded-2xl px-3.5 py-2 text-[13px] tabular-nums" />
                  </div>
                </div>
              )}

              {/* Confirmação do Endereço de Entrega */}
              <div>
                <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">
                  Confirme o endereço de entrega do cartão físico
                </label>
                <input type="text" required value={issueAddress} onChange={(e) => setIssueAddress(e.target.value)} placeholder="Rua, número, bairro, cidade - UF, CEP" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              </div>

              <input type="text" value={issueNick} onChange={(e) => setIssueNick(e.target.value)} placeholder="Apelido do cartão (opcional)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />

              <button type="submit" disabled={issueBusy} className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer disabled:opacity-50">
                {issueBusy ? 'Confirmando pedido e envio...' : 'Confirmar pedido e enviar para o endereço'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CARTÃO DE OUTRO BANCO (SOMENTE PAGAMENTO WALLET — SEM LIMITE E SEM VENCIMENTO!) */}
      {extOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-lg p-6 sm:p-7 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Adicionar Cartão de Outro Banco</h2>
                <p className="text-[12px] text-(--sw-text-muted)">Para pagamentos presenciais (NFC) e online pela Samsung Wallet.</p>
              </div>
              <button type="button" onClick={() => setExtOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {extErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{extErr}</div>}
            <form onSubmit={handleAddExternal} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select value={extIssuer} onChange={(e) => setExtIssuer(e.target.value)} className="sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  {EXTERNAL_ISSUERS.map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
                <select value={extBrand} onChange={(e) => setExtBrand(e.target.value)} className="sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  <option value="MASTERCARD">Mastercard</option>
                  <option value="VISA">Visa</option>
                  <option value="ELO">Elo</option>
                  <option value="AMEX">Amex</option>
                </select>
              </div>
              {extIssuer === 'Outro' && <input type="text" required value={extCustomIssuer} onChange={(e) => setExtCustomIssuer(e.target.value)} placeholder="Nome do banco" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />}
              <div className="grid grid-cols-2 gap-3">
                <select value={extFn} onChange={(e) => setExtFn(e.target.value as any)} className="sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  <option value="CREDIT">Crédito</option>
                  <option value="DEBIT">Débito</option>
                </select>
                <input type="text" value={extNick} onChange={(e) => setExtNick(e.target.value)} placeholder="Apelido (opcional)" className="sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              </div>
              <input type="text" value={extHolder} onChange={(e) => setExtHolder(e.target.value)} placeholder="Nome impresso no cartão" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              <input type="text" required value={extNumber} onChange={(e) => setExtNumber(e.target.value)} placeholder="Número do cartão (13–19 dígitos)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
              <div className="grid grid-cols-2 gap-3">
                <input type="text" required value={extExp} onChange={(e) => setExtExp(e.target.value)} placeholder="Validade (MM/AA)" maxLength={5} className="sw-input rounded-2xl px-3 py-2.5 text-[13px] font-mono" />
                <input type="text" required value={extCvv} onChange={(e) => setExtCvv(e.target.value)} placeholder="CVV" maxLength={4} className="sw-input rounded-2xl px-3 py-2.5 text-[13px] font-mono" />
              </div>
              <button type="submit" disabled={extBusy} className="w-full samsung-btn-primary py-3 text-[14px] font-semibold cursor-pointer disabled:opacity-50">
                {extBusy ? 'Adicionando...' : 'Salvar na Samsung Wallet'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADICIONAR PASSE */}
      {passOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-6 sm:p-7 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Adicionar passe</h2>
              <button type="button" onClick={() => setPassOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {pErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{pErr}</div>}
            <form onSubmit={handleCreatePass} className="space-y-3">
              <select value={pCat} onChange={(e) => setPCat(e.target.value as any)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                <option value="TRANSPORT">Transporte</option>
                <option value="COUPON">Cupom</option>
                <option value="LOYALTY">Fidelidade</option>
                <option value="DIGITAL_ID">CPF Digital</option>
                <option value="BOARDING_PASS">Embarque</option>
              </select>
              {pCat !== 'DIGITAL_ID' && (
                <>
                  <input type="text" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Título" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <input type="text" value={pProvider} onChange={(e) => setPProvider(e.target.value)} placeholder="Emissor / Empresa" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <input type="text" value={pCode} onChange={(e) => setPCode(e.target.value)} placeholder="Código" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                </>
              )}
              <input type="text" value={pSubtitle} onChange={(e) => setPSubtitle(e.target.value)} placeholder="Detalhe extra" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              <div className="grid grid-cols-2 gap-3">
                <input type="text" value={pExpires} onChange={(e) => setPExpires(e.target.value)} placeholder="Validade" className="sw-input rounded-2xl px-3 py-2.5 text-[13px]" />
                <input type="number" step="0.01" value={pBalance} onChange={(e) => setPBalance(e.target.value)} placeholder="Saldo / Pontos" className="sw-input rounded-2xl px-3 py-2.5 text-[13px]" />
              </div>
              <button type="submit" disabled={pBusy} className="w-full samsung-btn-blue py-3 text-[14px] font-semibold cursor-pointer disabled:opacity-50">{pBusy ? 'Salvando...' : 'Adicionar item'}</button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={stepUpMode !== null}
        title={
          stepUpMode?.type === 'reveal'
            ? 'Autorizar visualização do CVV'
            : stepUpMode?.type === 'activateDelivery'
            ? 'Confirmar desbloqueio do cartão'
            : stepUpMode?.type === 'walletPay'
            ? 'Autorizar pagamento Samsung Wallet'
            : 'Autorizar resgate Samsung Rewards'
        }
        busy={stepUpBusy}
        error={stepUpErr}
        onClose={() => { setStepUpMode(null); setStepUpErr(''); }}
        onConfirm={handleConfirmStepUp}
      />
    </div>
  );
}
