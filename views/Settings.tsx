import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award, Camera, ChevronRight, ClipboardList, Compass, Eye, EyeOff, Github, Globe, Linkedin, LogOut, Mail, Send, Twitter, UserRound, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { UserRole, WalletBinding } from '../types';
import { api } from '../services/backend';
import { convex } from '../services/convex';
import { errorMessage } from '../services/errors';
import { sessionToken } from '../services/session';
import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { Avatar, Badge, Button, ButtonAnchor, Card, Field, IconButton, Input, Notice, PageHeader, Spinner, Textarea } from '../components/ds';
import { shortAddress } from '../lib/format';
import { mailto } from '../lib/site';

interface SettingsProps {
  userId: string;
  role: UserRole;
  authEmail: string | null;
  walletAddress: string | null;
  onBindWallet: () => void;
  onProfileUpdated?: () => void;
  onLogout: () => void;
}

type SocialKey = 'twitter' | 'linkedin' | 'github' | 'telegram' | 'website';
type Socials = Record<SocialKey, string>;

const EMPTY_SOCIALS: Socials = { twitter: '', linkedin: '', github: '', telegram: '', website: '' };

const SOCIAL_FIELDS: Array<{ key: SocialKey; label: string; icon: LucideIcon; placeholder: string }> = [
  { key: 'linkedin', label: 'LinkedIn', icon: Linkedin, placeholder: 'linkedin.com/in/you' },
  { key: 'twitter', label: 'X', icon: Twitter, placeholder: '@handle' },
  { key: 'github', label: 'GitHub', icon: Github, placeholder: 'username' },
  { key: 'telegram', label: 'Telegram', icon: Send, placeholder: '@handle' },
  { key: 'website', label: 'Website', icon: Globe, placeholder: 'yoursite.com' },
];

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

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

const Settings: React.FC<SettingsProps> = ({ userId, role, authEmail, walletAddress, onBindWallet, onProfileUpdated, onLogout }) => {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [bio, setBio] = useState('');
  const [socials, setSocials] = useState<Socials>(EMPTY_SOCIALS);
  const [email, setEmail] = useState(authEmail ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const avatarInput = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [binding, setBinding] = useState<WalletBinding | null>(null);
  const [isBinding, setIsBinding] = useState(false);

  useEffect(() => {
    api.getBinding(userId).then(b => { if (b) setBinding(b); });
    convex.query(convexApi.profiles.me, { sessionToken: sessionToken() }).then(profile => {
      if (!profile) return;
      setName(profile.name || '');
      setTitle(profile.title || '');
      setBio(profile.bio || '');
      setAvatarUrl(profile.avatarUrl || null);
      setEmail(profile.email || authEmail || '');
      setSocials({ ...EMPTY_SOCIALS, ...Object.fromEntries(Object.entries(profile.socials ?? {}).filter(([, v]) => v)) });
    }).catch(() => {});
  }, [userId, authEmail]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter the name you want other people to see.'); return; }
    setSaving(true);
    setError('');
    try {
      await convex.mutation(convexApi.profiles.updateProfile, {
        sessionToken: sessionToken(),
        name: name.trim(),
        title: title.trim(),
        bio: bio.trim(),
        socials,
      });
      onProfileUpdated?.();
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(errorMessage(err, 'Your changes were not saved. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError('');
    if (!file.type.startsWith('image/')) { setAvatarError('Choose an image file, such as a JPG or PNG.'); return; }
    if (file.size > MAX_AVATAR_BYTES) { setAvatarError('Choose an image under 5 MB.'); return; }
    setUploading(true);
    try {
      const uploadUrl = await convex.mutation(convexApi.profiles.generateAvatarUploadUrl, { sessionToken: sessionToken() });
      const res = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      if (!res.ok) throw new Error('Upload failed');
      const { storageId } = (await res.json()) as { storageId: Id<'_storage'> };
      const url = await convex.mutation(convexApi.profiles.setAvatar, { sessionToken: sessionToken(), storageId });
      setAvatarUrl(url);
      onProfileUpdated?.();
    } catch (err) {
      setAvatarError(errorMessage(err, 'Your photo was not uploaded. Try again.'));
    }
    setUploading(false);
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (!currentPw || !newPw || !confirmPw) { setPwMessage({ ok: false, text: 'Fill in all three password fields.' }); return; }
    if (newPw.length < 8) { setPwMessage({ ok: false, text: 'Your new password needs at least 8 characters.' }); return; }
    if (newPw !== confirmPw) { setPwMessage({ ok: false, text: 'The new passwords do not match.' }); return; }
    setChangingPw(true);
    try {
      const result = await convex.action(convexApi.authActions.changePassword, { sessionToken: sessionToken(), currentPassword: currentPw, newPassword: newPw });
      if (result.ok) {
        setPwMessage({ ok: true, text: 'Password changed. Any other devices using your account have been logged out.' });
        setCurrentPw(''); setNewPw(''); setConfirmPw('');
      } else {
        setPwMessage({ ok: false, text: result.error ?? 'Your password was not changed. Try again.' });
      }
    } catch {
      setPwMessage({ ok: false, text: 'Your password was not changed. Check your connection and try again.' });
    }
    setChangingPw(false);
  };

  const [walletError, setWalletError] = useState('');

  const bindWallet = async () => {
    if (!walletAddress) return;
    setIsBinding(true);
    setWalletError('');
    try {
      await api.generateBindingNonce(userId);
      setBinding(await api.bindWallet(userId, walletAddress, 'sig_verify'));
      onBindWallet();
    } catch (err) {
      setWalletError(errorMessage(err, 'Your wallet was not linked. Try again.'));
    } finally {
      setIsBinding(false);
    }
  };

  const linked = binding?.address ?? null;
  const pwType = showPw ? 'text' : 'password';

  return (
    <div className="ui-page">
      <PageHeader title="Settings" description="Your profile, password, wallet and account." />

      <div className="mb-2 grid gap-3 sm:grid-cols-2 md:hidden">
        <QuickLink to="/profile/current" icon={UserRound} label="View your profile" />
        {role === UserRole.LEARNER && <QuickLink to="/submit-project" icon={ClipboardList} label="Projects" />}
        {role === UserRole.LEARNER && <QuickLink to="/certificates" icon={Award} label="Certificates" />}
        {role === UserRole.LEARNER && <QuickLink to="/career-compass" icon={Compass} label="Career Compass" />}
      </div>

      <Section title="Profile" description="This is what employers and other learners see on your profile.">
        <div className="mb-6 flex items-center gap-4">
          <input ref={avatarInput} type="file" accept="image/*" className="visually-hidden" tabIndex={-1} aria-hidden onChange={uploadAvatar} />
          <span className="relative inline-flex">
            <Avatar name={name || authEmail} src={avatarUrl} size={64} />
            {uploading && (
              <span className="absolute inset-0 flex items-center justify-center" style={{ borderRadius: 999, background: 'var(--color-overlay)' }}>
                <Spinner size={18} label="Uploading photo" />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <Button size="sm" variant="secondary" icon={Camera} onClick={() => avatarInput.current?.click()} disabled={uploading}>
              {avatarUrl ? 'Change photo' : 'Add a photo'}
            </Button>
            <p className="mt-1.5 t-caption">JPG, PNG or GIF, up to 5 MB.</p>
          </div>
        </div>
        {avatarError && <Notice tone="danger" className="mb-5">{avatarError}</Notice>}

        <form onSubmit={saveProfile} noValidate className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Display name" htmlFor="display-name" error={error && !name.trim() ? error : null}>
              <Input id="display-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={80} />
            </Field>
            <Field label="Headline" htmlFor="headline" optional>
              <Input id="headline" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="Smart contract developer" />
            </Field>
          </div>
          <Field label="Bio" htmlFor="bio" optional hint="One or two sentences about what you do or are learning.">
            <Textarea id="bio" rows={3} value={bio} onChange={e => setBio(e.target.value)} maxLength={500} style={{ minHeight: 96 }} />
          </Field>

          <fieldset className="flex flex-col gap-3">
            <legend className="ui-label">Links <span className="t-muted" style={{ fontWeight: 400 }}>(optional)</span></legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {SOCIAL_FIELDS.map(({ key, label, icon, placeholder }) => (
                <div key={key}>
                  <label htmlFor={`social-${key}`} className="visually-hidden">{label}</label>
                  <Input
                    id={`social-${key}`}
                    icon={icon}
                    value={socials[key]}
                    onChange={e => setSocials(s => ({ ...s, [key]: e.target.value }))}
                    placeholder={`${label}: ${placeholder}`}
                    maxLength={200}
                    autoComplete="off"
                  />
                </div>
              ))}
            </div>
          </fieldset>

          {error && name.trim() && <Notice tone="danger">{error}</Notice>}
          {saved && <Notice tone="success">Profile saved.</Notice>}
          <div><Button type="submit" loading={saving}>Save profile</Button></div>
        </form>
      </Section>

      <Section title="Password" description="Use at least 8 characters. You stay logged in on this device after changing it.">
        <form onSubmit={changePassword} noValidate className="flex flex-col gap-5">
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <Field label="Current password" htmlFor="current-pw">
            <Input id="current-pw" type={pwType} value={currentPw} onChange={e => setCurrentPw(e.target.value)} autoComplete="current-password" />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="New password" htmlFor="new-pw">
              <Input id="new-pw" type={pwType} value={newPw} onChange={e => setNewPw(e.target.value)} autoComplete="new-password" minLength={8} />
            </Field>
            <Field label="Repeat new password" htmlFor="confirm-pw">
              <Input id="confirm-pw" type={pwType} value={confirmPw} onChange={e => setConfirmPw(e.target.value)} autoComplete="new-password" minLength={8} />
            </Field>
          </div>
          {pwMessage && <Notice tone={pwMessage.ok ? 'success' : 'danger'}>{pwMessage.text}</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" loading={changingPw}>Change password</Button>
            <IconButton
              icon={showPw ? EyeOff : Eye}
              label={showPw ? 'Hide passwords' : 'Show passwords'}
              aria-pressed={showPw}
              onClick={() => setShowPw(v => !v)}
            />
          </div>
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
        {walletError && <Notice tone="danger" className="mt-4">{walletError}</Notice>}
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
            To change your email, write to our support team from this address.{' '}
            <a href={mailto('Email change request')} className="ui-link">Contact support</a>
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
