import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookOpen, Briefcase, Check, Eye, EyeOff, GraduationCap, Lock, Mail, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { UserRole } from '../types';
import { convex } from '../services/convex';
import { api } from '../convex/_generated/api';
import { Button, ButtonAnchor, Field, Input, Notice, Segmented } from '../components/ds';
import { mailto, SUPPORT_EMAIL } from '../lib/site';

interface LoginProps {
  onWalletLogin: (address: string, role: UserRole) => void;
  onLoginSuccess?: (userId: string, email: string) => Promise<void>;
}

type Mode = 'signin' | 'signup';
type SignupRole = 'LEARNER' | 'EDUCATOR' | 'EMPLOYER';

const ROLES: Array<{ value: SignupRole; label: string; description: string; icon: LucideIcon }> = [
  { value: 'LEARNER', label: 'Learner', description: 'Take courses and apply for jobs', icon: BookOpen },
  { value: 'EDUCATOR', label: 'Educator', description: 'Publish courses and grade projects', icon: GraduationCap },
  { value: 'EMPLOYER', label: 'Employer', description: 'Post roles and find talent', icon: Briefcase },
];

const BENEFITS: Record<SignupRole, string[]> = {
  LEARNER: [
    'Browse every course and its price before you pay',
    'Take the Career Compass to find a path that suits you',
    'Join course chats and ask questions as you learn',
  ],
  EDUCATOR: [
    'Publish courses with video lessons and written notes',
    'Set assignments and grade submissions with feedback',
    'Answer learners in your course chatroom',
  ],
  EMPLOYER: [
    'Post roles to the FINODIV jobs board',
    'Search learner profiles by skill',
    'See completed courses and certificates before you reach out',
  ],
};

const PasswordInput: React.FC<{
  id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean; placeholder?: string;
}> = ({ id, value, onChange, autoComplete, invalid, placeholder }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        icon={Lock}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        style={{ paddingRight: 48 }}
      />
      <button
        type="button"
        onClick={() => setShow(s => !s)}
        className="ui-iconbtn absolute right-1 top-1/2 -translate-y-1/2"
        style={{ width: 38, height: 38 }}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </button>
    </div>
  );
};

const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const location = useLocation();
  const initial = (location.state ?? {}) as { mode?: Mode; role?: SignupRole };

  const [mode, setMode] = useState<Mode>(initial.mode === 'signup' ? 'signup' : 'signin');
  const [role, setRole] = useState<SignupRole>(initial.role && ROLES.some(r => r.value === initial.role) ? initial.role : 'LEARNER');
  const [forgot, setForgot] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setServerError('');
    setForgot(false);
  };

  useEffect(() => {
    const next = (location.state ?? {}) as { mode?: Mode; role?: SignupRole };
    if (next.mode) switchMode(next.mode);
    if (next.role && ROLES.some(r => r.value === next.role)) setRole(next.role);
  }, [location.key]);

  const validate = () => {
    const next: Record<string, string> = {};
    const trimmed = email.trim();
    if (mode === 'signup' && !name.trim()) next.name = 'Enter your full name.';
    if (!trimmed) next.email = 'Enter your email address.';
    else if (!/^\S+@\S+\.\S+$/.test(trimmed)) next.email = 'Enter an email address in the format name@example.com.';
    if (!password) next.password = 'Enter your password.';
    else if (mode === 'signup' && password.length < 8) next.password = 'Use at least 8 characters.';
    if (mode === 'signup' && password && confirm !== password) next.confirm = 'The two passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;
    setLoading(true);
    const normalisedEmail = email.trim().toLowerCase();
    try {
      const result = mode === 'signin'
        ? await convex.action(api.authActions.signIn, { email: normalisedEmail, password })
        : await convex.action(api.authActions.signUp, { email: normalisedEmail, password, name: name.trim(), role });
      if (result.error || !result.userId) {
        setServerError(result.error ?? (mode === 'signin' ? 'We could not sign you in. Check your email and password and try again.' : 'We could not create your account. Try again in a moment.'));
      } else {
        const resultEmail = 'email' in result && typeof result.email === 'string' ? result.email : normalisedEmail;
        await onLoginSuccess?.(result.userId, resultEmail);
      }
    } catch (err: any) {
      setServerError(err?.message ?? 'We could not reach FINODIV. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const heading = mode === 'signin' ? 'Welcome back' : 'Create your FINODIV account';
  const subheading = mode === 'signin'
    ? 'Log in to carry on with your courses, chats and applications.'
    : 'It is free to create an account. You only pay when you enrol on a course.';

  return (
    <div className="ui-container py-10 sm:py-14 lg:py-20">
      <div className="mx-auto grid max-w-5xl items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-20">
        <div className="lg:pt-6">
          <h1 className="t-h1">{heading}</h1>
          <p className="t-lead mt-4" style={{ maxWidth: '36ch' }}>{subheading}</p>
          {mode === 'signup' && (
            <ul className="mt-8 hidden flex-col gap-3 lg:flex">
              {BENEFITS[role].map(item => (
                <li key={item} className="flex items-start gap-3 t-secondary">
                  <Check size={19} aria-hidden style={{ color: 'var(--color-accent)', marginTop: 3 }} />
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ui-card p-6 sm:p-8" style={{ borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-md)' }}>
          {forgot ? (
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>Reset your password</h2>
              <p className="mt-3 t-secondary">
                Email our support team from the address you signed up with and we will reset your password for you,
                usually within a working day.
              </p>
              <ButtonAnchor className="mt-6" block href={mailto('Password reset request')} icon={Mail}>Email {SUPPORT_EMAIL}</ButtonAnchor>
              <Button className="mt-3" block variant="ghost" onClick={() => setForgot(false)}>Back to log in</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <Segmented
                label="Log in or create an account"
                className="mb-7 w-full [&>button]:flex-1 [&>button]:justify-center"
                value={mode}
                onChange={switchMode}
                options={[{ value: 'signin', label: 'Log in' }, { value: 'signup', label: 'Create account' }]}
              />

              {serverError && <Notice tone="danger" className="mb-5">{serverError}</Notice>}

              <div className="flex flex-col gap-5">
                {mode === 'signup' && (
                  <fieldset>
                    <legend className="ui-label">I am joining as</legend>
                    <div className="grid gap-2">
                      {ROLES.map(({ value, label, description, icon: Icon }) => {
                        const selected = role === value;
                        return (
                          <label
                            key={value}
                            className="flex cursor-pointer items-center gap-3 px-3.5 py-3"
                            style={{
                              borderRadius: 'var(--radius-md)',
                              border: `1px solid ${selected ? 'var(--color-accent)' : 'var(--color-border-strong)'}`,
                              background: selected ? 'var(--color-accent-soft)' : 'var(--color-bg-card)',
                              transition: 'border-color 0.15s, background-color 0.15s',
                            }}
                          >
                            <input type="radio" name="role" value={value} checked={selected} onChange={() => setRole(value)} className="ui-check" />
                            <Icon size={18} aria-hidden style={{ color: selected ? 'var(--color-accent)' : 'var(--color-text-muted)' }} />
                            <span className="min-w-0">
                              <span className="block" style={{ fontWeight: 600, fontSize: 14.5 }}>{label}</span>
                              <span className="block t-caption">{description}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {mode === 'signup' && (
                  <Field label="Full name" htmlFor="name" error={errors.name}>
                    <Input id="name" icon={UserRound} value={name} onChange={e => setName(e.target.value)} autoComplete="name" aria-invalid={!!errors.name || undefined} />
                  </Field>
                )}

                <Field label="Email address" htmlFor="email" error={errors.email}>
                  <Input id="email" icon={Mail} type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!errors.email || undefined} />
                </Field>

                <Field label="Password" htmlFor="password" error={errors.password} hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
                  <PasswordInput id="password" value={password} onChange={setPassword} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} invalid={!!errors.password} />
                </Field>

                {mode === 'signup' && (
                  <Field label="Confirm password" htmlFor="confirm" error={errors.confirm}>
                    <PasswordInput id="confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!errors.confirm} />
                  </Field>
                )}

                {mode === 'signin' && (
                  <button type="button" className="ui-link -mt-2 self-start t-small" onClick={() => { setForgot(true); setServerError(''); }}>
                    Forgot your password?
                  </button>
                )}

                <Button type="submit" size="lg" block loading={loading}>
                  {mode === 'signin' ? 'Log in' : 'Create account'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
