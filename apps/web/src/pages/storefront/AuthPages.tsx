import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, Input, StatusBanner } from '../../components/ui/Primitives';

export function LoginPage({ portalLabel }: { portalLabel?: 'Admin' | 'Staff' | 'Customer' }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = await login(email, password);
      if (user.userType === 'ADMIN') navigate('/admin');
      else if (user.userType === 'STAFF') navigate('/staff');
      else navigate('/account');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-6 py-16">
      <p className="text-[11px] uppercase tracking-[0.2em] text-ink-3">
        {portalLabel ? `ALOKA ${portalLabel} Portal` : 'Sign In'}
      </p>
      <h1 className="mt-2 font-serif text-4xl text-ink">Welcome back.</h1>
      <p className="mt-2 text-sm text-ink-2">
        {portalLabel === 'Staff'
          ? 'Staff accounts are provisioned by ALOKA Administration. Public registration is disabled.'
          : 'Enter your credentials to continue.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5 border border-stone bg-paper p-7">
        {error && <StatusBanner tone="danger">{error}</StatusBanner>}
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Email</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@aloka.in" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Password</label>
          <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      {!portalLabel && (
        <p className="mt-5 text-center text-sm text-ink-2">
          New to ALOKA?{' '}
          <Link to="/register" className="text-ink underline underline-offset-4">Create customer account</Link>
        </p>
      )}
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register(name, email, password);
      navigate('/account');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-6 py-16">
      <p className="text-[11px] uppercase tracking-[0.2em] text-ink-3">Customer Account</p>
      <h1 className="mt-2 font-serif text-4xl text-ink">Create Account</h1>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5 border border-stone bg-paper p-7">
        {error && <StatusBanner tone="danger">{error}</StatusBanner>}
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Full Name</label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Email</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.12em] text-ink-3">Password</label>
          <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1 text-[11px] text-ink-3">Minimum 8 chars, uppercase, lowercase, and a number.</p>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Creating...' : 'Create Account'}
        </Button>
      </form>
    </div>
  );
}

export function AccountPage() {
  const { user, logout } = useAuth();
  if (!user) return <LoginPage portalLabel="Customer" />;
  return (
    <div className="mx-auto max-w-4xl px-6 py-14">
      <p className="text-[11px] uppercase tracking-[0.2em] text-ink-3">Account</p>
      <h1 className="mt-2 font-serif text-4xl text-ink">{user.name}</h1>
      <p className="mt-1 text-sm text-ink-2">{user.email} · {user.userType}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {user.userType === 'ADMIN' && <Link to="/admin"><Button>Open Admin Portal</Button></Link>}
        {(user.userType === 'STAFF' || user.userType === 'ADMIN') && (
          <Link to="/staff"><Button variant="secondary">Open Staff ERP Portal</Button></Link>
        )}
        <Button variant="ghost" onClick={logout}>Sign Out</Button>
      </div>
    </div>
  );
}
