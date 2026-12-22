'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DEFAULT_INSTITUTION, InstitutionInfo } from '@/lib/institution';

const navItems = [
  { label: 'Início', href: '/', icon: LayoutDashboard },
  { label: 'Pix', href: '/pix', icon: Send },
  { label: 'Cartões Visa', href: '/cards', icon: CreditCard },
  { label: 'Extrato', href: '/extract', icon: History },
  { label: 'Segurança', href: '/security', icon: ShieldCheck },
];

interface SidebarProps {
  institution?: InstitutionInfo;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  institution = DEFAULT_INSTITUTION,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === '/login' || pathname === '/register') {
    return null;
  }

  function handleLogout() {
    localStorage.removeItem('wallet_token');
    onCloseMobile?.();
    router.push('/login');
  }

  const content = (
    <div className="h-full flex flex-col bg-white border-r border-[#E5E5E7] px-5 py-6">
      <div className="flex items-start justify-between mb-8 px-1">
        <div>
          <span className="block text-[11px] font-bold tracking-[0.22em] text-[#1428A0] uppercase">
            Samsung
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[20px] font-bold tracking-tight text-black leading-none">
              Wallet
            </span>
            <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#F2F2F4] text-[#555555] border border-[#E5E5E7]">
              Sandbox
            </span>
          </div>
          <p className="text-[11px] text-[#757575] mt-2 leading-snug">
            {institution.legalName}
          </p>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="md:hidden p-1.5 rounded-full hover:bg-[#F2F2F4] text-[#555555]"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="space-y-1 flex-1">
        {navItems.map(({ label, href, icon: Icon }) => {
          const isActive =
            href === '/' ? pathname === '/' : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              onClick={() => onCloseMobile?.()}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-[14px] font-medium transition-colors ${
                isActive
                  ? 'bg-black text-white'
                  : 'text-[#555555] hover:text-black hover:bg-[#F2F2F4]'
              }`}
            >
              <Icon
                size={18}
                strokeWidth={isActive ? 2.1 : 1.75}
                className="shrink-0"
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="pt-4 border-t border-[#E5E5E7] space-y-3">
        <div className="rounded-2xl bg-[#F7F7F7] px-3.5 py-3 text-[11px] text-[#555555] space-y-0.5">
          <p className="font-semibold text-black">
            COMPE {institution.compeCode} · Agência {institution.defaultBranch}
          </p>
          <p className="tabular-nums text-[#757575]">ISPB {institution.ispb}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[14px] font-medium text-[#555555] hover:text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
        >
          <LogOut size={17} strokeWidth={1.75} />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden md:block fixed left-0 top-0 h-screen w-64 z-40">
        {content}
      </aside>

      {mobileOpen && (
        <div className="no-print md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="no-print relative w-72 max-w-[82vw] h-full shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

export default Sidebar;
