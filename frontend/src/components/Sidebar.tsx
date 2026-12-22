'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CreditCard,
  History,
  LayoutDashboard,
  Send,
  ShieldCheck,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Transferências Pix', href: '/pix', icon: Send },
  { label: 'Meus Cartões', href: '/cards', icon: CreditCard },
  { label: 'Livro-Razão', href: '/extract', icon: History },
  { label: 'Segurança & Anti-Fraude', href: '/security', icon: ShieldCheck },
];

export function Sidebar() {
  const pathname = usePathname();

  if (pathname === '/login' || pathname === '/register') {
    return null;
  }

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-slate-950 border-r border-slate-800/80 p-5 flex flex-col z-40">
      <div className="mb-8 px-2">
        <span className="text-xl font-bold tracking-tight text-indigo-400">
          WalletCore
        </span>
      </div>

      <nav className="space-y-1.5 flex-1">
        {navItems.map(({ label, href, icon: Icon }) => {
          const isActive =
            href === '/' ? pathname === '/' : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                isActive
                  ? 'bg-indigo-600/15 text-indigo-300 border-indigo-400/60'
                  : 'text-slate-400 border-transparent hover:text-slate-100 hover:bg-slate-900'
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

export default Sidebar;