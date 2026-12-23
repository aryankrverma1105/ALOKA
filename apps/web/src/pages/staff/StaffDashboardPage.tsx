import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ShieldCheck, CalendarClock, ArrowLeftRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { Button, Input, PageHeader, StatusBanner } from '../../components/ui/Primitives';

export function StaffDashboardPage() {
  const { user, refreshUser } = useAuth();
  const [curr, setCurr] = useState('');
  const [next, setNext] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Forced password change screen for newly provisioned staff accounts
  if (user?.mustChangePassword) {
    return (
      <div className="mx-auto max-w-md py-12">
        <PageHeader
          eyebrow="Security Gate"
          title="Change Temporary Password"
          description="Your administrator requires you to set a private password before accessing shop-floor ERP modules."
        />
        <form
          className="space-y-4 border border-stone bg-paper p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await apiRequest('/auth/change-password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword: curr, newPassword: next }),
              });
              setDone(true);
              await refreshUser();
            } catch (error) {
              setErr((error as Error).message);
            }
          }}
        >
          {err && <StatusBanner tone="danger">{err}</StatusBanner>}
          {done && <StatusBanner tone="success">Password updated. Please sign in again.</StatusBanner>}
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Temporary Password</label>
            <Input type="password" required value={curr} onChange={(e) => setCurr(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">New Password</label>
            <Input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">Update Password</Button>
        </form>
      </div>
    );
  }

  const cards = [
    { label: 'My Work Orders', desc: 'Start, pause, log output into quarantined QC batches.', to: '/staff/work-orders', icon: ClipboardList },
    { label: 'Production Schedule', desc: 'Inspect active work center queue and target dates.', to: '/staff/schedule', icon: CalendarClock },
    { label: 'Quality Inspections', desc: 'Complete optical/safety checklists and release approved batches.', to: '/staff/quality', icon: ShieldCheck },
    { label: 'Inventory Operations', desc: 'Record stock receipts, issues, and inspect balances.', to: '/staff/inventory', icon: ArrowLeftRight },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={`Staff Portal · ${user?.roleName || 'Operator'}`}
        title={`Welcome, ${user?.name.split(' ')[0]}`}
        description="Your access is scoped to your assigned role and permission overrides. Every manufacturing action is audit-logged."
      />
      <div className="grid gap-5 md:grid-cols-2">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.to} to={c.to} className="group border border-stone bg-paper p-6 transition hover:border-ink">
              <Icon className="h-5 w-5 text-glow" />
              <h2 className="mt-4 font-serif text-2xl text-ink">{c.label}</h2>
              <p className="mt-1.5 text-sm text-ink-2">{c.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
