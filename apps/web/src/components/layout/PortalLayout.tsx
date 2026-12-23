import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  RefreshCw,
  ShoppingBag,
  Layers,
  SunDim,
  Factory,
  FileSpreadsheet,
  Boxes,
  Warehouse,
  ArrowLeftRight,
  CalendarClock,
  ClipboardList,
  ShieldCheck,
  PackageCheck,
  Users,
  KeyRound,
  ScrollText,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  FolderTree,
  Tags,
  Receipt,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/api';

interface NavGroup {
  label: string;
  items: Array<{ label: string; to: string; icon: React.ComponentType<{ className?: string }> }>;
}

const ADMIN_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
      { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Shopify Commerce',
    items: [
      { label: 'Connection & Sync', to: '/admin/shopify', icon: RefreshCw },
      { label: 'Shopify Orders', to: '/admin/orders', icon: Receipt },
      { label: 'Customers', to: '/admin/customers', icon: UserCheck },
    ],
  },
  {
    label: 'Catalog & Experience',
    items: [
      { label: 'Products', to: '/admin/products', icon: ShoppingBag },
      { label: 'Categories (6 Core)', to: '/admin/categories', icon: FolderTree },
      { label: 'Collections', to: '/admin/collections', icon: Tags },
      { label: 'LightDimmer', to: '/admin/dimmer', icon: SunDim },
    ],
  },
  {
    label: 'Manufacturing ERP',
    items: [
      { label: 'ERP Dashboard', to: '/admin/manufacturing', icon: Factory },
      { label: 'Bills of Materials', to: '/admin/bom', icon: FileSpreadsheet },
      { label: 'Raw Materials', to: '/admin/raw-materials', icon: Boxes },
      { label: 'Warehouses', to: '/admin/warehouses', icon: Warehouse },
      { label: 'Inventory & Ledger', to: '/admin/inventory', icon: ArrowLeftRight },
      { label: 'Production Plans', to: '/admin/production-plans', icon: Layers },
      { label: 'Work Orders', to: '/admin/work-orders', icon: ClipboardList },
      { label: 'Scheduling Board', to: '/admin/schedule', icon: CalendarClock },
      { label: 'Quality Control', to: '/admin/quality', icon: ShieldCheck },
      { label: 'Finished Goods', to: '/admin/finished-goods', icon: PackageCheck },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users & Admins', to: '/admin/users', icon: UserCheck },
      { label: 'Staff Directory', to: '/admin/staff', icon: Users },
      { label: 'Roles & Permissions', to: '/admin/roles', icon: KeyRound },
      { label: 'Sessions & Activity Log', to: '/admin/audit-logs', icon: ScrollText },
      { label: 'Settings', to: '/admin/settings', icon: Settings },
    ],
  },
];

const STAFF_GROUPS: NavGroup[] = [
  {
    label: 'Floor Workspace',
    items: [
      { label: 'Overview', to: '/staff', icon: LayoutDashboard },
      { label: 'My Work Orders', to: '/staff/work-orders', icon: ClipboardList },
      { label: 'Production Schedule', to: '/staff/schedule', icon: CalendarClock },
      { label: 'Quality Inspections', to: '/staff/quality', icon: ShieldCheck },
      { label: 'Inventory Ops', to: '/staff/inventory', icon: ArrowLeftRight },
    ],
  },
];

export function PortalLayout({ mode }: { mode: 'admin' | 'staff' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const groups = mode === 'admin' ? ADMIN_GROUPS : STAFF_GROUPS;

  const handleLogout = async () => {
    await logout();
    navigate(mode === 'admin' ? '/admin/login' : '/staff/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-night text-paper">
      <div className="flex h-16 items-center justify-between border-b border-paper/10 px-5">
        <Link to="/" className="font-serif text-xl tracking-[0.18em] text-paper">
          ALOKA
        </Link>
        <span className="border border-glow/50 bg-glow/15 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-glow">
          {mode === 'admin' ? 'Admin' : 'Staff ERP'}
        </span>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-2.5 text-[10px] uppercase tracking-[0.16em] text-ink-3">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/admin' || item.to === '/staff'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 px-2.5 py-2 text-xs tracking-[0.04em] transition',
                          isActive
                            ? 'bg-paper/12 text-glow'
                            : 'text-stone/80 hover:bg-paper/5 hover:text-paper'
                        )
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-paper/10 p-4">
        <div className="mb-3">
          <p className="truncate text-xs font-medium text-paper">{user?.name}</p>
          <p className="truncate text-[11px] text-ink-3">{user?.roleName || user?.userType}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link to="/" className="text-[11px] uppercase tracking-[0.12em] text-stone hover:text-paper">
            Storefront
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-stone hover:text-glow"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-paper">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-night/50 p-4 text-left text-paper"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Workspace Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-stone bg-paper px-5 lg:hidden">
          <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5 text-ink" />
          </button>
          <span className="font-serif text-lg tracking-[0.16em]">ALOKA</span>
          <span className="text-[10px] uppercase tracking-[0.12em] text-ink-3">{mode}</span>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
