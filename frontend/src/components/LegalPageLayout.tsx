'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  FileText,
  Lock,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';

export interface LegalTocItem {
  id: string;
  label: string;
}

interface LegalPageLayoutProps {
  badge: string;
  title: string;
  subtitle: string;
  versionLabel: string;
  updatedAt: string;
  toc: LegalTocItem[];
  children: React.ReactNode;
}

const LEGAL_TABS = [
  { href: '/seguranca', label: 'Segurança', icon: ShieldCheck },
  { href: '/privacidade', label: 'Privacidade (LGPD)', icon: Lock },
  { href: '/termos', label: 'Termos e Condições', icon: FileText },
];

export function LegalPageLayout({
  badge,
  title,
  subtitle,
  versionLabel,
  updatedAt,
  toc,
  children,
}: LegalPageLayoutProps) {
  const pathname = usePathname();
  const { theme, mounted, toggleTheme } = useTheme();
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    setHasSession(Boolean(localStorage.getItem('wallet_token')));
  }, []);

  return (
    <div className="min-h-screen flex flex-col justify-between sw-fade-in">
      {/* Barra superior institucional Fluid Glass */}
      <header className="no-print sticky top-0 z-40 w-full border-b border-(--sw-border) fluid-glass">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3">
          <Link href={hasSession ? '/' : '/login'} className="flex items-center gap-2.5 shrink-0">
            <SamsungLogo className="h-3.5 w-auto" />
            <span className="h-4 w-px bg-(--sw-border)" />
            <span className="text-[15px] font-bold tracking-tight text-(--sw-text)">Wallet</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 sw-fluid-pill p-1">
            {LEGAL_TABS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-all ${
                    active
                      ? 'samsung-btn-tab-active'
                      : 'text-(--sw-text-secondary) hover:text-(--sw-text) hover:bg-(--sw-surface-muted)'
                  }`}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              title="Imprimir / Salvar PDF"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-semibold samsung-btn-outline cursor-pointer"
            >
              <Printer size={14} /> PDF
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              className="p-2.5 rounded-full sw-fluid-pill text-(--sw-text) cursor-pointer"
            >
              {mounted && theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <Link
              href={hasSession ? '/' : '/login'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-bold samsung-btn-primary"
            >
              <ArrowLeft size={13} />
              <span>{hasSession ? 'Voltar à conta' : 'Acessar conta'}</span>
            </Link>
          </div>
        </div>

        {/* Navegação mobile entre documentos */}
        <div className="md:hidden border-t border-(--sw-border) px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
          {LEGAL_TABS.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap ${
                  active ? 'samsung-btn-tab-active' : 'samsung-btn-tab text-(--sw-text-secondary)'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </header>

      {/* Conteúdo principal */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-6">
        {/* Banner Hero */}
        <section className="samsung-card sw-card-enter p-6 sm:p-8 lg:p-10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
              {badge}
            </span>
            <span className="text-[11.5px] text-(--sw-text-muted) tabular-nums">
              {versionLabel} · Atualizado em {updatedAt}
            </span>
          </div>
          <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-(--sw-text) leading-tight">
            {title}
          </h1>
          <p className="text-[13.5px] sm:text-[14.5px] text-(--sw-text-secondary) leading-relaxed max-w-4xl">
            {subtitle}
          </p>
        </section>

        {/* Grid: Sumário lateral fixo + Documento completo */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="no-print lg:col-span-3 lg:sticky lg:top-24 samsung-card p-5 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-text-muted)">
              Índice do documento
            </p>
            <nav className="space-y-1">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="block px-3 py-2 rounded-xl text-[12.5px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text) hover:bg-(--sw-surface-muted) transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="pt-3 border-t border-(--sw-border) text-[11px] text-(--sw-text-muted) space-y-1">
              <p className="font-bold text-(--sw-text)">999 - Banco Samsung Brasil S.A.</p>
              <p>CNPJ 99.845.900/0001-05</p>
              <p>Central 24h: 4004-0999</p>
              <p>SAC: 0800 999 0001</p>
              <p>Ouvidoria: 0800 999 0002</p>
            </div>
          </aside>

          <article className="lg:col-span-9 space-y-5">
            {children}
          </article>
        </div>
      </div>

      {/* Rodapé institucional */}
      <footer className="no-print w-full border-t border-(--sw-border) fluid-glass mt-10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11.5px] text-(--sw-text-muted)">
          <span>
            Copyright © 2026 999 - Banco Samsung Brasil S.A. · CNPJ 99.845.900/0001-05 · Todos os direitos reservados.
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/seguranca" className="hover:text-(--sw-text) hover:underline">Segurança</Link>
            <Link href="/privacidade" className="hover:text-(--sw-text) hover:underline">Privacidade (LGPD)</Link>
            <Link href="/termos" className="hover:text-(--sw-text) hover:underline">Termos e Condições</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
