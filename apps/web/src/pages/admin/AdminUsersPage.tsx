import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, UserPlus, KeyRound, ShieldAlert } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Input, KpiStat, Modal, PageHeader, Select, StatusBanner } from '../../components/ui/Primitives';

interface UserRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  userType: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  activeSessions: number;
  staffProfile?: {
    employeeCode: string;
    department?: string | null;
    designation?: string | null;
    role: { id: string; name: string; slug: string };
  } | null;
}

interface UsersResponse {
  data: UserRow[];
  meta?: {
    total: number;
    page: number;
    totalPages: number;
    summary: { total: number; active: number; admins: number; staff: number; customers: number };
  };
}

function formatDateTime(input: string | null | undefined): string {
  if (!input) return 'Never';
  return new Date(input).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'ALL' | 'ADMIN' | 'STAFF' | 'CUSTOMER'>('ALL');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    userType: 'ADMIN' as 'ADMIN' | 'STAFF' | 'CUSTOMER',
    mustChangePassword: false,
    roleId: '',
    employeeCode: '',
    department: '',
    designation: '',
  });
  const [createErr, setCreateErr] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    userType: 'ADMIN' as 'ADMIN' | 'STAFF' | 'CUSTOMER',
    isActive: true,
    roleId: '',
    department: '',
  });
  const [editErr, setEditErr] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetForceChange, setResetForceChange] = useState(true);
  const [resetErr, setResetErr] = useState<string | null>(null);

  const queryParams = new URLSearchParams();
  if (tab !== 'ALL') queryParams.set('userType', tab);
  if (search.trim()) queryParams.set('search', search.trim());
  queryParams.set('limit', '100');

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['admin-users', tab, search],
    queryFn: () => apiRequest<UsersResponse>(`/users?${queryParams.toString()}`),
  });

  const { data: rolesRes } = useQuery({
    queryKey: ['roles-list'],
    queryFn: () => apiRequest<{ data: Array<{ id: string; name: string; slug: string }> }>('/permissions/roles'),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-users'] });
    qc.invalidateQueries({ queryKey: ['staff-list'] });
    qc.invalidateQueries({ queryKey: ['audit-logs'] });
    qc.invalidateQueries({ queryKey: ['active-sessions'] });
  };

  const createMut = useMutation({
    mutationFn: () =>
      apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: createForm.name.trim(),
          email: createForm.email.trim(),
          phone: createForm.phone.trim() || null,
          password: createForm.password,
          userType: createForm.userType,
          mustChangePassword: createForm.mustChangePassword,
          ...(createForm.userType === 'STAFF'
            ? {
                roleId: createForm.roleId,
                employeeCode: createForm.employeeCode.trim(),
                department: createForm.department.trim() || null,
                designation: createForm.designation.trim() || null,
              }
            : {}),
        }),
      }),
    onSuccess: () => {
      refresh();
      setCreateOpen(false);
      setCreateErr(null);
      setNotice({ tone: 'success', text: `Created ${createForm.userType} account for ${createForm.email}.` });
      setCreateForm({
        name: '',
        email: '',
        phone: '',
        password: '',
        userType: 'ADMIN',
        mustChangePassword: false,
        roleId: '',
        employeeCode: '',
        department: '',
        designation: '',
      });
    },
    onError: (e: Error) => setCreateErr(e.message),
  });

  const editMut = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error('No user selected');
      return apiRequest(`/users/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          phone: editForm.phone.trim() || null,
          userType: editForm.userType,
          isActive: editForm.isActive,
          ...(editForm.userType === 'STAFF' && editForm.roleId
            ? { roleId: editForm.roleId, department: editForm.department.trim() || null }
            : {}),
        }),
      });
    },
    onSuccess: () => {
      refresh();
      setEditTarget(null);
      setEditErr(null);
      setNotice({ tone: 'success', text: 'Account updated successfully.' });
    },
    onError: (e: Error) => setEditErr(e.message),
  });

  const resetMut = useMutation({
    mutationFn: () => {
      if (!resetTarget) throw new Error('No user selected');
      return apiRequest(`/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPassword, mustChangePassword: resetForceChange }),
      });
    },
    onSuccess: () => {
      refresh();
      const targetEmail = resetTarget?.email;
      setResetTarget(null);
      setResetPassword('');
      setResetErr(null);
      setNotice({ tone: 'success', text: `Password reset for ${targetEmail}. Existing sessions signed out.` });
    },
    onError: (e: Error) => setResetErr(e.message),
  });

  const users = usersRes?.data ?? [];
  const summary = usersRes?.meta?.summary;

  const openEditModal = (u: UserRow) => {
    setEditErr(null);
    setEditTarget(u);
    setEditForm({
      name: u.name,
      phone: u.phone || '',
      userType: u.userType,
      isActive: u.isActive,
      roleId: u.staffProfile?.role.id || '',
      department: u.staffProfile?.department || '',
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Users & Admins"
        description="Create new Admin accounts, role-scoped Staff accounts, or Customer accounts. Manage active status and reset passwords securely."
        actions={
          <Button
            onClick={() => {
              setCreateErr(null);
              setCreateOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5" /> Create Account
          </Button>
        }
      />

      {notice && (
        <div className="mb-6">
          <StatusBanner tone={notice.tone}>{notice.text}</StatusBanner>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiStat label="Total Accounts" value={summary?.total ?? '—'} />
        <KpiStat label="Admins" value={summary?.admins ?? '—'} accent />
        <KpiStat label="Staff" value={summary?.staff ?? '—'} />
        <KpiStat label="Customers" value={summary?.customers ?? '—'} />
        <KpiStat label="Active" value={summary?.active ?? '—'} />
      </div>

      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'ADMIN', 'STAFF', 'CUSTOMER'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`border px-3.5 py-1.5 text-[11px] uppercase tracking-[0.12em] transition ${
                tab === t ? 'border-ink bg-ink text-paper' : 'border-stone text-ink-2 hover:border-ink'
              }`}
            >
              {t === 'ALL' ? 'All Users' : `${t}s`}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="overflow-x-auto border border-stone bg-paper">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone bg-paper-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">
            <tr>
              <th className="px-5 py-3">User</th>
              <th className="px-5 py-3">Type / Role</th>
              <th className="px-5 py-3">Last Login</th>
              <th className="px-5 py-3">Live Sessions</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-ink-3">
                  Loading accounts...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-ink-3">
                  No matching accounts found.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-paper-2/40">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">
                      {u.name} {u.id === currentUser?.id && <span className="text-[10px] uppercase tracking-[0.1em] text-glow">(You)</span>}
                    </p>
                    <p className="text-xs text-ink-3">{u.email}</p>
                    {u.phone && <p className="text-[11px] text-ink-3">{u.phone}</p>}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge tone={u.userType === 'ADMIN' ? 'glow' : u.userType === 'STAFF' ? 'warning' : 'neutral'}>
                      {u.userType}
                    </Badge>
                    {u.staffProfile && (
                      <p className="mt-1 text-xs text-ink-2">
                        {u.staffProfile.role.name} · <span className="font-mono text-[10px]">{u.staffProfile.employeeCode}</span>
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-ink-2">
                    {formatDateTime(u.lastLoginAt)}
                    <p className="text-[10px] text-ink-3">Joined {formatDate(u.createdAt)}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    {u.activeSessions > 0 ? (
                      <Badge tone="success">{u.activeSessions} Online</Badge>
                    ) : (
                      <span className="text-xs text-ink-3">Offline</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge tone={u.isActive ? 'success' : 'danger'}>{u.isActive ? 'Active' : 'Disabled'}</Badge>
                    {u.mustChangePassword && <Badge tone="warning" className="ml-1.5">Reset Required</Badge>}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => openEditModal(u)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Reset password"
                        onClick={() => {
                          setResetErr(null);
                          setResetPassword('');
                          setResetForceChange(true);
                          setResetTarget(u);
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Admin / Staff / Customer Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create User or Admin Account">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
        >
          {createErr && <StatusBanner tone="danger">{createErr}</StatusBanner>}
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Account Type</label>
            <Select
              value={createForm.userType}
              onChange={(e) =>
                setCreateForm({
                  ...createForm,
                  userType: e.target.value as 'ADMIN' | 'STAFF' | 'CUSTOMER',
                  mustChangePassword: e.target.value === 'STAFF',
                })
              }
            >
              <option value="ADMIN">Admin (Full Platform Access)</option>
              <option value="STAFF">Staff (Role-Based ERP Access)</option>
              <option value="CUSTOMER">Customer (Storefront Account)</option>
            </Select>
          </div>

          {createForm.userType === 'ADMIN' && (
            <StatusBanner tone="warning">
              <span className="flex items-center gap-2 text-xs">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Admin accounts have full access to Shopify sync, Manufacturing ERP, User Management, and Audit Logs.
              </span>
            </StatusBanner>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Full Name</label>
              <Input required value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} placeholder="e.g. Aryan Verma" />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Phone (optional)</label>
              <Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="+91 98..." />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Email Address</label>
            <Input type="email" required value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} placeholder="name@aloka.in" />
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Password (min 8 chars)</label>
            <Input type="password" required minLength={8} value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} />
          </div>

          {createForm.userType === 'STAFF' && (
            <div className="grid grid-cols-1 gap-4 border-t border-stone pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">System Role</label>
                <Select required value={createForm.roleId} onChange={(e) => setCreateForm({ ...createForm, roleId: e.target.value })}>
                  <option value="">Select role...</option>
                  {(rolesRes?.data ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Employee Code</label>
                <Input required value={createForm.employeeCode} onChange={(e) => setCreateForm({ ...createForm, employeeCode: e.target.value })} placeholder="EMP-105" />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Department</label>
                <Input value={createForm.department} onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })} placeholder="Production" />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Designation</label>
                <Input value={createForm.designation} onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })} placeholder="Floor Lead" />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={createForm.mustChangePassword}
              onChange={(e) => setCreateForm({ ...createForm, mustChangePassword: e.target.checked })}
            />
            Force user to change password on first login
          </label>

          <Button type="submit" disabled={createMut.isPending} className="w-full">
            {createMut.isPending ? 'Creating Account...' : `Create ${createForm.userType} Account`}
          </Button>
        </form>
      </Modal>

      {/* Edit Account Modal */}
      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={`Edit Account — ${editTarget?.email || ''}`}>
        {editTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              editMut.mutate();
            }}
          >
            {editErr && <StatusBanner tone="danger">{editErr}</StatusBanner>}
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Full Name</label>
              <Input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Phone</label>
                <Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Account Type</label>
                <Select
                  value={editForm.userType}
                  disabled={editTarget.id === currentUser?.id}
                  onChange={(e) => setEditForm({ ...editForm, userType: e.target.value as 'ADMIN' | 'STAFF' | 'CUSTOMER' })}
                >
                  <option value="ADMIN">Admin</option>
                  <option value="STAFF">Staff</option>
                  <option value="CUSTOMER">Customer</option>
                </Select>
              </div>
            </div>

            {editForm.userType === 'STAFF' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Staff Role</label>
                  <Select value={editForm.roleId} onChange={(e) => setEditForm({ ...editForm, roleId: e.target.value })}>
                    <option value="">Select role...</option>
                    {(rolesRes?.data ?? []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">Department</label>
                  <Input value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })} />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                disabled={editTarget.id === currentUser?.id}
                checked={editForm.isActive}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
              />
              Account Active (disabling signs the user out immediately)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={editMut.isPending}>{editMut.isPending ? 'Saving...' : 'Save Changes'}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reset Password Modal */}
      <Modal open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Password — ${resetTarget?.email || ''}`}>
        {resetTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              resetMut.mutate();
            }}
          >
            {resetErr && <StatusBanner tone="danger">{resetErr}</StatusBanner>}
            <p className="text-xs text-ink-2">
              Setting a new password will immediately revoke all active login sessions for this user.
            </p>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.12em] text-ink-3">New Password (min 8 chars)</label>
              <Input type="password" required minLength={8} value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input type="checkbox" checked={resetForceChange} onChange={(e) => setResetForceChange(e.target.checked)} />
              Force user to change password on next login
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={resetMut.isPending}>{resetMut.isPending ? 'Updating...' : 'Reset Password'}</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
