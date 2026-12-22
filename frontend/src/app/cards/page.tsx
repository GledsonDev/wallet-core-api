'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { api } from '@/lib/api';

interface CardItem {
  id: string;
  cardNumberMasked: string;
  type: string;
  status: string;
  expirationDate?: string;
}

export default function CardsPage() {
  const router = useRouter();
  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [actionCardId, setActionCardId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [revealedCvvs, setRevealedCvvs] = useState<Record<string, string>>({});

  async function loadCards() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<CardItem[]>('/cards');
      setCards(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.message || 'Não foi possível carregar os cartões.'
        );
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
    loadCards();
  }, [router]);

  async function handleIssueCard(type: 'PHYSICAL' | 'VIRTUAL') {
    setIssuing(true);
    setError('');
    try {
      await api.post('/cards', { type });
      await loadCards();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.response?.data ||
          `Erro ao emitir cartão ${type === 'VIRTUAL' ? 'virtual' : 'físico'}.`
      );
    } finally {
      setIssuing(false);
    }
  }

  async function handleToggleBlock(cardId: string, isBlocked: boolean) {
    setActionCardId(cardId);
    setError('');
    try {
      await api.patch(`/cards/${cardId}/${isBlocked ? 'unblock' : 'block'}`);
      if (!isBlocked) {
        setRevealedCvvs((prev) => {
          const next = { ...prev };
          delete next[cardId];
          return next;
        });
      }
      await loadCards();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.response?.data ||
          `Erro ao ${isBlocked ? 'desbloquear' : 'bloquear'} o cartão.`
      );
    } finally {
      setActionCardId(null);
    }
  }

  async function handleToggleCvv(cardId: string) {
    if (revealedCvvs[cardId]) {
      setRevealedCvvs((prev) => {
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
      return;
    }

    setError('');
    try {
      const response = await api.get(`/cards/${cardId}/reveal-cvv`);
      const data = response.data;
      const cvv = typeof data === 'string' ? data : data?.cvv ?? String(data);

      setRevealedCvvs((prev) => ({ ...prev, [cardId]: cvv }));

      setTimeout(() => {
        setRevealedCvvs((prev) => {
          if (!prev[cardId]) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        });
      }, 30000);
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.response?.data ||
          'Erro ao revelar o CVV.'
      );
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors mb-2"
            >
              <ArrowLeft size={16} />
              Voltar ao Dashboard
            </Link>
            <h1 className="text-2xl font-bold text-white">Meus Cartões</h1>
            <p className="text-sm text-slate-400">
              Emissão, consulta segura de CVV e bloqueio ou desbloqueio imediato.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => handleIssueCard('VIRTUAL')}
              disabled={issuing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <Plus size={16} />
              Novo Virtual
            </button>
            <button
              onClick={() => handleIssueCard('PHYSICAL')}
              disabled={issuing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-50 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <Plus size={16} />
              Novo Físico
            </button>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm flex items-center gap-2">
            <ShieldAlert size={18} />
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-56 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : cards.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
            <CreditCard size={36} className="mx-auto text-slate-600 mb-3" />
            <p className="text-slate-300 font-medium">
              Você ainda não tem cartões emitidos.
            </p>
            <p className="text-slate-500 text-sm mt-1">
              Use os botões acima para emitir um cartão virtual ou físico.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {cards.map((card) => {
              const isBlocked = card.status === 'BLOCKED';
              const isCvvVisible = Boolean(revealedCvvs[card.id]);
              const isBusy = actionCardId === card.id;

              return (
                <div
                  key={card.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-6 shadow-xl"
                >
                  <div
                    className={`rounded-xl p-5 border ${
                      isBlocked
                        ? 'bg-slate-950 border-rose-500/30 opacity-70'
                        : 'bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 border-indigo-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-6">
                      <span className="text-xs font-semibold tracking-wider uppercase text-indigo-300">
                        WalletCore • {card.type}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                          isBlocked
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {isBlocked ? 'BLOQUEADO' : card.status}
                      </span>
                    </div>

                    <p className="text-lg font-mono tracking-widest text-white mb-6">
                      {card.cardNumberMasked}
                    </p>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <div>
                        <p className="uppercase text-[10px] text-slate-500">
                          Validade
                        </p>
                        <p className="text-slate-200 font-medium">
                          {card.expirationDate || '—'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="uppercase text-[10px] text-slate-500">CVV</p>
                        <p className="text-slate-200 font-mono font-semibold">
                          {isCvvVisible ? revealedCvvs[card.id] : '•••'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleToggleCvv(card.id)}
                      disabled={isBlocked}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-500/50 disabled:opacity-40 text-sm text-slate-200 transition-colors cursor-pointer"
                    >
                      {isCvvVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                      {isCvvVisible ? 'Ocultar CVV' : 'Revelar CVV'}
                    </button>

                    <button
                      onClick={() => handleToggleBlock(card.id, isBlocked)}
                      disabled={isBusy}
                      className={`flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer disabled:opacity-50 ${
                        isBlocked
                          ? 'bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/20 text-rose-400'
                      }`}
                    >
                      {isBlocked ? <LockOpen size={16} /> : <Lock size={16} />}
                      {isBusy
                        ? 'Aguarde...'
                        : isBlocked
                        ? 'Desbloquear'
                        : 'Bloquear'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}