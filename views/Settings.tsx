import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, ChevronRight, ClipboardList, Compass, LogOut, Mail, UserRound, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { UserRole, WalletBinding } from '../types';
import { api } from '../services/backend';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import { Avatar, Badge, Button, ButtonAnchor, Card, Field, Input, Notice, PageHeader, Textarea } from '../components/ds';
import { shortAddress } from '../lib/format';
import { mailto } from '../lib/site';

interface SettingsProps {
  userId: string;
  role: UserRole;
  authEmail: string | null;
  walletAddress: string | null;
  onBindWallet: () => void;
  onLogout: () => void;
}

const Section: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({ title, description, children }) => (
  <section className="grid gap-5 py-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-12" style={{ borderTop: '1px solid var(--color-border)' }}>
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>{title}</h2>
      {description && <p className="mt-1 t-small t-muted" style={{ maxWidth: '36ch' }}>{description}</p>}
    </div>
    <div className="min-w-0">{children}</div>
  </section>
);

const QuickLink: React.FC<{ to: string; icon: LucideIcon; label: string }> = ({ to, icon: Icon, label }) => (
  <Link to={to} className="ui-card ui-card--interactive flex items-center gap-3 px-4 py-3.5">
    <Icon size={18} aria-hidden style={{ color: 'var(--color-accent)' }} />
    <span className="flex-1" style={{ fontWeight: 500 }}>{label}</span>
    <ChevronRight size={18} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
  </Link>
);

const Settings: React.FC<SettingsProps> = ({ userId, role, authEmail, walletAddress, onBindWallet, onLogout }) => {
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState(authEmail ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [binding, setBinding] = useState<WalletBinding | null>(null);
  const [isBinding, setIsBinding] = useState(false);

  useEffect(() => {
    api.getBinding(userId).then(b => { if (b) setBinding(b); });
    convex.query(convexApi.profiles.getByUserId, { userId }).then(profile => {
      if (!profile) return;
      setName(profile.name || '');
      setBio(profile.bio || '');
      setEmail(profile.email || authEmail || '');
    }).catch(() => {});
  }, [userId, authEmail]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter the name you want other people to see.'); return; }
    setSaving(true);
    setError('');
    try {
      await convex.mutation(convexApi.profiles.upsert, { userId, name: name.trim(), email, bio: bio.trim() });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    } catch {
      setError('Your changes were not saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const bindWallet = async () => {
    if (!walletAddress) return;
    setIsBinding(true);
    try {
      await api.generateBindingNonce(userId);
      setBinding(await api.bindWallet(userId, walletAddress, 'sig_verify'));
      onBindWallet();
    } finally {
      setIsBinding(false);
    }
  };

  const linked = binding?.address ?? null;

  return (
    <div className="ui-page">
      <PageHeader title="Settings" description="Your profile, wallet and account." />

      <div className="mb-2 grid gap-3 sm:grid-cols-2 md:hidden">
        <QuickLink to="/profile/current" icon={UserRound} label="View your profile" />
        {role === UserRole.LEARNER && <QuickLink to="/submit-project" icon={ClipboardList} label="Projects" />}
        {role === UserRole.LEARNER && <QuickLink to="/certificates" icon={Award} label="Certificates" />}
        {role === UserRole.LEARNER && <QuickLink to="/career-compass" icon={Compass} label="Career Compass" />}
      </div>

      <Section title="Profile" description="This is what employers and other learners see on your profile.">
        <form onSubmit={saveProfile} noValidate className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <Avatar name={name || authEmail} size={56} />
            <div className="min-w-0">
              <p className="truncate" style={{ fontWeight: 600 }}>{name || 'Your name'}</p>
              <Link to="/profile/current" className="ui-link t-small">View your public profile</Link>
            </div>
          </div>
          <Field label="Display name" htmlFor="display-name" error={error && !name.trim() ? error : null}>
            <Input id="display-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} />
          </Field>
          <Field label="Bio" htmlFor="bio" optional hint="One or two sentences about what you do or are learning.">
            <Textarea id="bio" rows={3} value={bio} onChange={e => setBio(e.target.value)} maxLength={280} style={{ minHeight: 96 }} />
          </Field>
          {error && name.trim() && <Notice tone="danger">{error}</Notice>}
          {saved && <Notice tone="success">Profile saved.</Notice>}
          <div><Button type="submit" loading={saving}>Save profile</Button></div>
        </form>
      </Section>

      <Section title="Wallet" description="Used to pay in USDT and to receive your certificates as NFTs.">
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
              <Wallet size={19} aria-hidden />
            </span>
            <div className="min-w-0">
              <p style={{ fontWeight: 600 }}>{linked ? 'Wallet linked' : walletAddress ? 'Wallet connected' : 'No wallet connected'}</p>
              <p className="t-mono t-caption truncate">{linked ? shortAddress(linked) : walletAddress ? shortAddress(walletAddress) : 'BNB Smart Chain'}</p>
            </div>
          </div>
          {linked ? (
            <Badge tone="success">Linked to your account</Badge>
          ) : walletAddress ? (
            <Button size="sm" onClick={bindWallet} loading={isBinding}>Link to my account</Button>
          ) : (
            <Button size="sm" variant="secondary" icon={Wallet} onClick={onBindWallet}>Connect wallet</Button>
          )}
        </Card>
      </Section>

      <Section title="Account" description="How you sign in to FINODIV.">
        <div className="flex flex-col gap-4">
          <Card className="flex items-center gap-3 p-5">
            <Mail size={18} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
            <div className="min-w-0">
              <p className="t-caption">Email</p>
              <p className="truncate" style={{ fontWeight: 500 }}>{email || 'Not set'}</p>
            </div>
          </Card>
          <p className="t-small t-secondary">
            To change your email or password, email our support team from this address.{' '}
            <a href={mailto('Account change request')} className="ui-link">Contact support</a>
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonAnchor variant="secondary" href={mailto('Account deletion request')}>Ask to delete my account</ButtonAnchor>
            <Button variant="ghost" icon={LogOut} onClick={onLogout}>Log out</Button>
          </div>
        </div>
      </Section>
    </div>
  );
};

export default Settings;
