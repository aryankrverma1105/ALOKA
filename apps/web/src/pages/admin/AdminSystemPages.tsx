import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest, formatINR, formatDate } from '../../lib/api';
import { Badge, Button, KpiStat, Modal, PageHeader, Input, Select, StatusBanner } from '../../components/ui/Primitives';

// Orders
export function AdminOrdersPage() {
  const { data } = useQuery({
    queryKey: ['shopify-orders'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          orderNumber: string;
          customerName?: string;
          customerEmail?: string;
          financialStatus: string;
          fulfillmentStatus: string;
          totalPricePaise: number;
          orderCreatedAt: string;
          demands: Array<{ id: string; requestedQty: number; allocatedQty: number; shortageQty: number; status: string }>;
        }>;
      }>('/shopify/orders'),
  });
  return (
    <div>
      <PageHeader eyebrow="Commerce → ERP" title="Shopify Orders & Demand" description="Incoming Shopify orders reserve approved stock and create manufacturing demands for shortages." />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Order</th>
              <th className="px-5 py-3">Customer</th>
              <th className="px-5 py-3">Payment</th>
              <th className="px-5 py-3">Fulfillment</th>
              <th className="px-5 py-3">Total</th>
              <th className="px-5 py-3">ERP Demand</th>
              <th className="px-5 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(data?.data ?? []).map((o) => (
              <tr key={o.id}>
                <td className="px-5 py-3 font-medium">{o.orderNumber}</td>
                <td className="px-5 py-3">
                  <p className="text-ink">{o.customerName || '—'}</p>
                  <p className="text-xs text-ink-3">{o.customerEmail}</p>
                </td>
                <td className="px-5 py-3"><Badge tone={o.financialStatus === 'PAID' ? 'success' : 'warning'}>{o.financialStatus}</Badge></td>
                <td className="px-5 py-3"><Badge tone="neutral">{o.fulfillmentStatus}</Badge></td>
                <td className="px-5 py-3 tabular-nums">{formatINR(o.totalPricePaise)}</td>
                <td className="px-5 py-3">{o.demands.length} line(s)</td>
                <td className="px-5 py-3 text-ink-2">{formatDate(o.orderCreatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Customers
export function AdminCustomersPage() {
  const { data } = useQuery({
    queryKey: ['customers'],
    queryFn: () =>
      apiRequest<{ data: Array<{ id: string; name: string; email: string; isActive: boolean; createdAt: string }> }>('/shopify/customers'),
  });
  return (
    <div>
      <PageHeader eyebrow="CRM" title="Customers" description="Registered storefront accounts linked to Shopify commerce records." />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(data?.data ?? []).length === 0 ? (
              <tr><td colSpan={4} className="px-5 py-8 text-center text-ink-3">No registered storefront customers yet.</td></tr>
            ) : (
              data!.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-3 font-medium">{c.name}</td>
                  <td className="px-5 py-3 text-ink-2">{c.email}</td>
                  <td className="px-5 py-3"><Badge tone={c.isActive ? 'success' : 'danger'}>{c.isActive ? 'Active' : 'Disabled'}</Badge></td>
                  <td className="px-5 py-3 text-ink-3">{formatDate(c.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Staff Management
export function AdminStaffPage() {
  const qc = useQueryClient();
  const { data: staffRes } = useQuery({
    queryKey: ['staff-list'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          employeeCode: string;
          department?: string;
          designation?: string;
          user: { name: string; email: string; isActive: boolean; mustChangePassword: boolean };
          role: { name: string };
          workCenter?: { name: string } | null;
        }>;
      }>('/staff'),
  });
  const { data: rolesRes } = useQuery({
    queryKey: ['roles-list'],
    queryFn: () => apiRequest<{ data: Array<{ id: string; name: string }> }>('/permissions/roles'),
  });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', employeeCode: '', temporaryPassword: '', roleId: '', department: '' });
  const [err, setErr] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: () => apiRequest('/staff', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-list'] });
      setOpen(false);
      setErr(null);
    },
    onError: (e: Error) => setErr(e.message),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Access Control"
        title="Staff Directory"
        description="No public staff registration exists. Provision accounts here with temporary passwords that require reset on first login."
        actions={<Button onClick={() => setOpen(true)}>Provision Staff Account</Button>}
      />
      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">Code</th>
              <th className="px-5 py-3">Name & Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3">Department</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {(staffRes?.data ?? []).map((s) => (
              <tr key={s.id}>
                <td className="px-5 py-3 font-mono text-xs">{s.employeeCode}</td>
                <td className="px-5 py-3">
                  <p className="font-medium text-ink">{s.user.name}</p>
                  <p className="text-xs text-ink-3">{s.user.email}</p>
                </td>
                <td className="px-5 py-3"><Badge tone="glow">{s.role.name}</Badge></td>
                <td className="px-5 py-3 text-ink-2">{s.department || '—'}</td>
                <td className="px-5 py-3">
                  <Badge tone={s.user.isActive ? 'success' : 'danger'}>{s.user.isActive ? 'Active' : 'Inactive'}</Badge>
                  {s.user.mustChangePassword && <Badge tone="warning" className="ml-1.5">Temp Pwd</Badge>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Provision Staff Account">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }}>
          {err && <StatusBanner tone="danger">{err}</StatusBanner>}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Full Name</label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Employee Code</label>
              <Input required value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} placeholder="EMP-105" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Work Email</label>
            <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Temporary Password</label>
            <Input type="password" required minLength={8} value={form.temporaryPassword} onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">System Role</label>
              <Select required value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
                <option value="">Select role...</option>
                {(rolesRes?.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Department</label>
              <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="Production" />
            </div>
          </div>
          <Button type="submit" disabled={createMut.isPending}>Create Staff Member</Button>
        </form>
      </Modal>
    </div>
  );
}

// Roles & Permission Matrix
export function AdminRolesPage() {
  const { data } = useQuery({
    queryKey: ['roles-list'],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          name: string;
          slug: string;
          description?: string;
          _count: { staffProfiles: number };
          rolePermissions: Array<{ permission: { code: string } }>;
        }>;
      }>('/permissions/roles'),
  });
  return (
    <div>
      <PageHeader eyebrow="RBAC Matrix" title="Roles & Permissions" description="Granular permission-based access enforced server-side on every protected API endpoint." />
      <div className="grid gap-5 md:grid-cols-2">
        {(data?.data ?? []).map((r) => (
          <div key={r.id} className="border border-stone bg-paper p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-ink">{r.name}</h3>
              <Badge tone="neutral">{r._count.staffProfiles} staff</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-2">{r.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {r.rolePermissions.map((rp) => (
                <span key={rp.permission.code} className="border border-stone/70 bg-paper-2 px-2 py-0.5 font-mono text-[10px] text-ink-2">
                  {rp.permission.code}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Audit Logs & Active Login Sessions (who is logged in from where + what activity everyone performs)
export function AdminAuditLogsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'activity' | 'sessions'>('activity');
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [includeRevoked, setIncludeRevoked] = useState(false);
  const [page, setPage] = useState(1);

  const activityParams = new URLSearchParams();
  activityParams.set('page', String(page));
  activityParams.set('limit', '50');
  if (search.trim()) activityParams.set('search', search.trim());
  if (actionFilter) activityParams.set('action', actionFilter);

  const { data: logsRes, refetch: refetchLogs, isFetching: logsFetching } = useQuery({
    queryKey: ['audit-logs', page, search, actionFilter],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          actorEmail?: string | null;
          actor?: { name: string; email: string; userType: string } | null;
          action: string;
          entityType: string;
          entityId?: string | null;
          changes?: unknown;
          ipAddress?: string | null;
          client?: { browser: string; os: string; device: string };
          createdAt: string;
        }>;
        meta?: { page: number; total: number; totalPages: number; actions: string[] };
      }>(`/audit-logs?${activityParams.toString()}`),
  });

  const { data: sessionsRes, refetch: refetchSessions, isFetching: sessionsFetching } = useQuery({
    queryKey: ['active-sessions', includeRevoked],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          user: { id: string; name: string; email: string; userType: string; roleName: string; lastLoginAt?: string | null };
          ipAddress: string;
          client: { browser: string; os: string; device: string };
          createdAt: string;
          expiresAt: string;
          revokedAt?: string | null;
          isActive: boolean;
        }>;
      }>(`/audit-logs/sessions?includeRevoked=${includeRevoked}`),
  });

  const revokeMut = useMutation({
    mutationFn: (sessionId: string) => apiRequest(`/audit-logs/sessions/${sessionId}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['active-sessions'] });
      qc.invalidateQueries({ queryKey: ['audit-logs'] });
    },
  });

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const actionTone = (action: string): 'success' | 'danger' | 'warning' | 'glow' | 'neutral' => {
    if (action.includes('FAILED') || action.includes('REVOKED') || action.includes('DEACTIVATED') || action.includes('DELETED') || action.includes('ARCHIVED')) return 'danger';
    if (action.includes('LOGIN') || action.includes('CREATED') || action.includes('APPROVED') || action.includes('PASS')) return 'success';
    if (action.includes('RESET') || action.includes('LOGOUT') || action.includes('REWORK')) return 'warning';
    if (action.includes('SYNC') || action.includes('DIMMER')) return 'glow';
    return 'neutral';
  };

  const activeSessionCount = (sessionsRes?.data ?? []).filter((s) => s.isActive).length;

  return (
    <div>
      <PageHeader
        eyebrow="Security & Monitoring"
        title="Login Sessions & Activity Log"
        description="Track who is logged in right now (IP, browser, OS, device) and every activity performed across Admin, Staff ERP, and Storefront."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void refetchLogs();
              void refetchSessions();
            }}
          >
            {logsFetching || sessionsFetching ? 'Refreshing...' : 'Refresh Now'}
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`border px-4 py-2 text-xs uppercase tracking-[0.12em] transition ${
            tab === 'activity' ? 'border-ink bg-ink text-paper' : 'border-stone text-ink-2 hover:border-ink'
          }`}
        >
          Activity & Audit Trail ({logsRes?.meta?.total ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab('sessions')}
          className={`border px-4 py-2 text-xs uppercase tracking-[0.12em] transition ${
            tab === 'sessions' ? 'border-ink bg-ink text-paper' : 'border-stone text-ink-2 hover:border-ink'
          }`}
        >
          Who Is Logged In ({activeSessionCount} active)
        </button>
      </div>

      {tab === 'sessions' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-2">Showing live authenticated refresh sessions with client IP and device details.</p>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input type="checkbox" checked={includeRevoked} onChange={(e) => setIncludeRevoked(e.target.checked)} />
              Show signed-out / revoked history
            </label>
          </div>
          <div className="overflow-x-auto border border-stone bg-paper">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone bg-paper-2 text-[10px] uppercase tracking-[0.12em] text-ink-3">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Device / Browser</th>
                  <th className="px-4 py-3">Logged In At</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone/50">
                {(sessionsRes?.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-ink-3">No sessions found.</td>
                  </tr>
                ) : (
                  sessionsRes!.data.map((s) => (
                    <tr key={s.id} className="hover:bg-paper-2/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{s.user.name}</p>
                        <p className="text-[11px] text-ink-3">{s.user.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={s.user.userType === 'ADMIN' ? 'glow' : 'neutral'}>{s.user.roleName}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-ink">{s.ipAddress}</td>
                      <td className="px-4 py-3 text-ink-2">
                        {s.client.browser} on {s.client.os}
                        <span className="ml-1.5 text-[10px] text-ink-3">({s.client.device})</span>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{fmtTime(s.createdAt)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Online' : 'Signed Out'}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {s.isActive ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={revokeMut.isPending}
                            onClick={() => revokeMut.mutate(s.id)}
                          >
                            Force Logout
                          </Button>
                        ) : (
                          <span className="text-[10px] text-ink-3">{s.revokedAt ? fmtTime(s.revokedAt) : 'Expired'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search email, IP address, action, entity..."
              className="max-w-xs"
            />
            <Select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            >
              <option value="">All Actions</option>
              {(logsRes?.meta?.actions ?? []).map((act) => (
                <option key={act} value={act}>{act}</option>
              ))}
            </Select>
          </div>

          <div className="overflow-x-auto border border-stone bg-paper">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone bg-paper-2 text-[10px] uppercase tracking-[0.12em] text-ink-3">
                <tr>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Who (User / Role)</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity & Details</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Device / Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone/50">
                {(logsRes?.data ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-ink-3">No activity records match your filter.</td>
                  </tr>
                ) : (
                  logsRes!.data.map((a) => (
                    <tr key={a.id} className="align-top hover:bg-paper-2/40">
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-3">{fmtTime(a.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-ink">{a.actor?.name || a.actorEmail || 'system'}</p>
                        <p className="text-[11px] text-ink-3">
                          {a.actorEmail || '—'} {a.actor?.userType ? `· ${a.actor.userType}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={actionTone(a.action)}>{a.action}</Badge>
                      </td>
                      <td className="max-w-xs px-4 py-2.5">
                        <p className="font-mono text-[11px] text-ink-2">
                          {a.entityType}{a.entityId ? ` · ${a.entityId.slice(0, 8)}` : ''}
                        </p>
                        {a.changes !== undefined && a.changes !== null && (
                          <p className="mt-1 break-all font-mono text-[10px] text-ink-3">
                            {JSON.stringify(a.changes).slice(0, 140)}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-ink-2">{a.ipAddress || 'Unknown'}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-2">
                        {a.client ? `${a.client.browser} · ${a.client.os}` : '—'}
                        {a.client && <span className="ml-1 text-[10px] text-ink-3">({a.client.device})</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {logsRes?.meta && logsRes.meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-ink-2">
              <span>
                Page {logsRes.meta.page} of {logsRes.meta.totalPages} ({logsRes.meta.total} events)
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="secondary" disabled={page >= logsRes.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Reports Overview
export function AdminReportsPage() {
  const { data } = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () =>
      apiRequest<{
        data: {
          productsCount: number;
          ordersCount: number;
          grossOrdersValuePaise: number;
          rawMaterialValuePaise: number;
          finishedGoodsRetailValuePaise: number;
          openShortageUnits: number;
          workOrdersByStatus: Array<{ status: string; count: number }>;
          qcByStatus: Array<{ status: string; count: number }>;
        };
      }>('/reports/overview'),
  });
  const r = data?.data;
  return (
    <div>
      <PageHeader eyebrow="Analytics" title="Operational & Inventory Reports" description="Real-time PostgreSQL aggregations across commerce demand, raw materials, and finished goods." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStat label="Gross Orders" value={r ? formatINR(r.grossOrdersValuePaise) : '—'} hint={`${r?.ordersCount ?? 0} orders`} />
        <KpiStat label="Raw Material Valuation" value={r ? formatINR(r.rawMaterialValuePaise) : '—'} />
        <KpiStat label="FG Retail Valuation" value={r ? formatINR(r.finishedGoodsRetailValuePaise) : '—'} />
        <KpiStat label="Open Shortage Units" value={r?.openShortageUnits ?? 0} accent />
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="border border-stone bg-paper p-6">
          <h2 className="font-serif text-xl">Work Orders by Status</h2>
          <div className="mt-4 space-y-2">
            {(r?.workOrdersByStatus ?? []).map((w) => (
              <div key={w.status} className="flex items-center justify-between border-b border-stone/50 py-2 text-sm">
                <span>{w.status}</span>
                <span className="font-medium tabular-nums">{w.count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="border border-stone bg-paper p-6">
          <h2 className="font-serif text-xl">Quality Inspections by Status</h2>
          <div className="mt-4 space-y-2">
            {(r?.qcByStatus ?? []).map((q) => (
              <div key={q.status} className="flex items-center justify-between border-b border-stone/50 py-2 text-sm">
                <span>{q.status}</span>
                <span className="font-medium tabular-nums">{q.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Settings
export function AdminSettingsPage() {
  const { data } = useQuery({
    queryKey: ['site-settings'],
    queryFn: () => apiRequest<{ data: Array<{ id: string; key: string; group: string; value: unknown; description?: string }> }>('/cms/settings'),
  });
  return (
    <div>
      <PageHeader eyebrow="Configuration" title="Platform Settings" description="Operational source-of-truth policies and ERP automation switches stored in PostgreSQL." />
      <div className="divide-y divide-stone border border-stone bg-paper">
        {(data?.data ?? []).map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div>
              <p className="font-mono text-xs text-ink">{s.key}</p>
              <p className="mt-0.5 text-xs text-ink-3">{s.description}</p>
            </div>
            <Badge tone="neutral">{JSON.stringify(s.value)}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}
