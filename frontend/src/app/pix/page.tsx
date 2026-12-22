'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertCircle,
    ArrowLeft,
    Check,
    CheckCircle2,
    Copy,
    KeyRound,
    Send,
} from 'lucide-react';
import { api } from '@/lib/api';

interface PixKeyItem {
    id: string;
    accountId: string;
    keyValue: string;
    keyType: string;
}

function generateIdempotencyKey() {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function PixPage() {
    const router = useRouter();

    // Transferência
    const [destinationKey, setDestinationKey] = useState('');
    const [amount, setAmount] = useState('');
    const [transferLoading, setTransferLoading] = useState(false);
    const [transferSuccess, setTransferSuccess] = useState('');
    const [transferError, setTransferError] = useState('');

    // Registro de chave
    const [keyType, setKeyType] = useState<'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM'>('CPF');
    const [keyValue, setKeyValue] = useState('');
    const [keyLoading, setKeyLoading] = useState(false);
    const [keySuccess, setKeySuccess] = useState('');
    const [keyError, setKeyError] = useState('');

    // Minhas chaves
    const [myKeys, setMyKeys] = useState<PixKeyItem[]>([]);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    async function loadMyKeys() {
        try {
            const response = await api.get<PixKeyItem[]>('/pix/keys');
            setMyKeys(Array.isArray(response.data) ? response.data : []);
        } catch {
            // Ignora se ainda não houver chaves
        }
    }

    useEffect(() => {
        const token = localStorage.getItem('wallet_token');
        if (!token) {
            router.replace('/login');
            return;
        }
        loadMyKeys();
    }, [router]);

    async function handleTransfer(e: React.FormEvent) {
        e.preventDefault();
        setTransferError('');
        setTransferSuccess('');

        const numericAmount = Number(amount.replace(',', '.'));
        if (!numericAmount || numericAmount <= 0) {
            setTransferError('Informe um valor válido maior que zero.');
            return;
        }

        setTransferLoading(true);
        try {
            await api.post('/pix', {
                destinationKey: destinationKey.trim(),
                amount: numericAmount,
                idempotencyKey: generateIdempotencyKey(),
            });

            setTransferSuccess('Transferência Pix realizada com sucesso!');
            setDestinationKey('');
            setAmount('');
        } catch (err: any) {
            setTransferError(
                err.response?.data?.message ||
                (typeof err.response?.data === 'string' ? err.response.data : null) ||
                'Não foi possível concluir a transferência. Verifique a chave de destino e o saldo.'
            );
        } finally {
            setTransferLoading(false);
        }
    }

    async function handleRegisterKey(e: React.FormEvent) {
        e.preventDefault();
        setKeyError('');
        setKeySuccess('');
        setKeyLoading(true);

        try {
            const payload =
                keyType === 'CPF' || keyType === 'RANDOM'
                    ? { keyType, keyValue: '' }
                    : { keyType, keyValue: keyValue.trim() };

            const response = await api.post<PixKeyItem>('/pix/keys', payload);
            setKeySuccess(`Chave Pix cadastrada: ${response.data.keyValue}`);
            setKeyValue('');
            await loadMyKeys();
        } catch (err: any) {
            setKeyError(
                err.response?.data?.message ||
                (typeof err.response?.data === 'string' ? err.response.data : null) ||
                'Erro ao cadastrar a chave Pix.'
            );
        } finally {
            setKeyLoading(false);
        }
    }

    function handleCopy(id: string, value: string) {
        navigator.clipboard.writeText(value);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    }

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
            <div className="max-w-5xl mx-auto space-y-8">
                <header className="flex items-center justify-between border-b border-slate-800 pb-6">
                    <div>
                        <Link
                            href="/"
                            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors mb-2"
                        >
                            <ArrowLeft size={16} />
                            Voltar ao Dashboard
                        </Link>
                        <h1 className="text-2xl font-bold text-white">Área Pix</h1>
                        <p className="text-sm text-slate-400">
                            Transferências instantâneas por qualquer chave e gestão das suas chaves Pix.
                        </p>
                    </div>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Transferência Pix */}
                    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                                <Send size={20} />
                            </div>
                            <div>
                                <h2 className="text-lg font-semibold text-white">
                                    Transferir via Pix
                                </h2>
                                <p className="text-xs text-slate-400">
                                    Aceita CPF, E-mail ou Chave Aleatória cadastrada.
                                </p>
                            </div>
                        </div>

                        {transferSuccess && (
                            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center gap-2">
                                <CheckCircle2 size={16} />
                                {transferSuccess}
                            </div>
                        )}

                        {transferError && (
                            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm flex items-center gap-2">
                                <AlertCircle size={16} />
                                {transferError}
                            </div>
                        )}

                        <form onSubmit={handleTransfer} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                                    Chave Pix de destino
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={destinationKey}
                                    onChange={(e) => setDestinationKey(e.target.value)}
                                    placeholder="CPF, e-mail ou chave aleatória"
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                                    Valor (R$)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    required
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    placeholder="0.00"
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={transferLoading}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                                {transferLoading ? 'Processando...' : 'Enviar Pix'}
                                {!transferLoading && <Send size={16} />}
                            </button>
                        </form>
                    </section>

                    {/* Cadastro de Chave Pix */}
                    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                                <KeyRound size={20} />
                            </div>
                            <div>
                                <h2 className="text-lg font-semibold text-white">
                                    Cadastrar Chave Pix
                                </h2>
                                <p className="text-xs text-slate-400">
                                    Associe seu CPF, e-mail ou gere uma chave aleatória.
                                </p>
                            </div>
                        </div>

                        {keySuccess && (
                            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center gap-2 break-all">
                                <CheckCircle2 size={16} className="shrink-0" />
                                {keySuccess}
                            </div>
                        )}

                        {keyError && (
                            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm flex items-center gap-2">
                                <AlertCircle size={16} className="shrink-0" />
                                {keyError}
                            </div>
                        )}

                        <form onSubmit={handleRegisterKey} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                                    Tipo de chave
                                </label>
                                <select
                                    value={keyType}
                                    onChange={(e) => {
                                        setKeyType(e.target.value as 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM');
                                        setKeyValue('');
                                    }}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                >
                                    <option value="CPF">Meu CPF</option>
                                    <option value="EMAIL">E-mail</option>
                                    <option value="PHONE">Telefone</option>
                                    <option value="RANDOM">Chave Aleatória (gerada automaticamente)</option>
                                </select>
                            </div>

                            {keyType === 'CPF' ? (
                                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                                    O CPF vinculado ao seu cadastro será registrado automaticamente como chave Pix.
                                </div>
                            ) : keyType === 'RANDOM' ? (
                                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                                    Uma chave aleatória (UUID) será gerada automaticamente pelo sistema.
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-1.5">
                                        {keyType === 'PHONE' ? 'Número de telefone' : 'Endereço de e-mail'}
                                    </label>
                                    <input
                                        type={keyType === 'PHONE' ? 'tel' : 'email'}
                                        required
                                        value={keyValue}
                                        onChange={(e) => setKeyValue(e.target.value)}
                                        placeholder={
                                            keyType === 'PHONE' ? '+5581999999999' : 'nome@exemplo.com'
                                        }
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={keyLoading}
                                className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-medium py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                                {keyLoading ? 'Cadastrando...' : 'Cadastrar Chave'}
                                {!keyLoading && <KeyRound size={16} />}
                            </button>
                        </form>
                    </section>
                </div>

                {/* Minhas Chaves Cadastradas */}
                <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                    <h2 className="text-lg font-semibold text-white mb-4">
                        Minhas Chaves Pix
                    </h2>
                    {myKeys.length === 0 ? (
                        <p className="text-sm text-slate-500">
                            Você ainda não cadastrou nenhuma chave Pix.
                        </p>
                    ) : (
                        <ul className="divide-y divide-slate-800">
                            {myKeys.map((item) => (
                                <li
                                    key={item.id}
                                    className="py-3.5 flex items-center justify-between gap-4"
                                >
                                    <div className="min-w-0">
                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                                            {item.keyType}
                                        </span>
                                        <p className="text-sm font-mono text-white truncate">
                                            {item.keyValue}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => handleCopy(item.id, item.keyValue)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 cursor-pointer shrink-0"
                                    >
                                        {copiedId === item.id ? (
                                            <>
                                                <Check size={14} className="text-emerald-400" />
                                                Copiada
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={14} />
                                                Copiar
                                            </>
                                        )}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}