import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Check, Copy, Search, UserCog, Users } from 'lucide-react';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { getSession } from '../../services/session';
import { api as convexApi } from '../../convex/_generated/api';
import {
  Avatar, Badge, Button, Card, Dialog, EmptyState, Input, Notice, PageHeader, Skeleton, Tabs,
} from '../../components/ds';
import type { Tone } from '../../components/ds';
import { formatDate, plural } from '../../lib/format';

type Account = FunctionReturnType<typeof convexApi.profiles.listAccounts>[number];
type Role = Account['role'];
// Admin roles are only granted in the Convex dashboard, never from this page.
type AssignableRole = 'LEARNER' | 'EDUCATOR' | 'EMPLOYER' | 'MOD';
type Filter = 'all' | 'learners' | 'employers' | 'educators' | 'staff';

// The server returns at most this many accounts, ordered by XP.
const ACCOUNT_CAP = 500;

const ROLE_LABEL: Record<Role, string> = {
  GUEST: 'Learner', LEARNER: 'Learner', EMPLOYER: 'Employer', EDUCATOR: 'Educator', ADMIN: 'Admin', MOD: 'Moderator',
};
const ROLE_TONE: Record<Role, Tone> = {
  GUEST: 'neutral', LEARNER: 'neutral', EMPLOYER: 'info', EDUCATOR: 'accent', ADMIN: 'warning', MOD: 'warning',
};
const FILTER_ROLES: Record<Exclude<Filter, 'all'>, Role[]> = {
  learners: ['LEARNER', 'GUEST'],
  employers: ['EMPLOYER'],
  educators: ['EDUCATOR'],
  staff: ['ADMIN', 'MOD'],
};

const ASSIGNABLE: Array<{ role: AssignableRole; label: string; description: string }> = [
  { role: 'LEARNER', label: 'Learner', description: 'Takes courses, hands in projects and applies for jobs.' },
  { role: 'EDUCATOR', label: 'Educator', description: 'Creates courses and grades the work handed in.' },
  { role: 'EMPLOYER', label: 'Employer', description: 'Posts roles, reviews applicants and searches for talent.' },
  { role: 'MOD', label: 'Moderator', description: 'Pins and deletes messages in the chat rooms.' },
];

const signupLink = () => `${window.location.origin}${window.location.pathname}#/login`;

const ManageUsers: React.FC = () => {
  const session = getSession();
  const accounts = useQuery(convexApi.profiles.listAccounts, session ? { sessionToken: session.token, limit: ACCOUNT_CAP } : 'skip');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [copied, setCopied] = useState(false);

  const [editing, setEditing] = useState<Account | null>(null);
  const [nextRole, setNextRole] = useState<Role>('LEARNER');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const list = accounts ?? [];
  const capped = list.length >= ACCOUNT_CAP;
  const counts = useMemo(() => ({
    all: list.length,
    learners: list.filter(a => FILTER_ROLES.learners.includes(a.role)).length,
    employers: list.filter(a => FILTER_ROLES.employers.includes(a.role)).length,
    educators: list.filter(a => FILTER_ROLES.educators.includes(a.role)).length,
    staff: list.filter(a => FILTER_ROLES.staff.includes(a.role)).length,
  }), [list]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(a =>
      (filter === 'all' || FILTER_ROLES[filter].includes(a.role)) &&
      (!q || a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q)),
    );
  }, [list, query, filter]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(signupLink());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setToast(`Copy this sign-up link: ${signupLink()}`);
    }
  };

  const openRole = (a: Account) => { setEditing(a); setNextRole(a.role === 'GUEST' ? 'LEARNER' : a.role); setError(''); };

  const saveRole = async () => {
    if (!editing) return;
    if (nextRole === editing.role) { setEditing(null); return; }
    setSaving(true);
    setError('');
    try {
      await convex.mutation(convexApi.profiles.updateRole, { sessionToken: session?.token ?? '', userId: editing.userId, role: nextRole as AssignableRole });
      const label = ROLE_LABEL[nextRole].toLowerCase();
      setToast(`${editing.name} is now ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}.`);
      setEditing(null);
    } catch (err) {
      setError(errorMessage(err, 'The role was not changed. Try again.'));
    }
    setSaving(false);
  };

  return (
    <div className="ui-page">
      <PageHeader
        title="Users"
        description="Everyone with a FINODIV account. Change what each person can do on the platform."
        actions={<Button variant="secondary" icon={copied ? Check : Copy} onClick={copyLink}>{copied ? 'Link copied' : 'Copy sign-up link'}</Button>}
      />

      {toast && (
        <Notice tone="success" className="mb-6" action={<button type="button" className="ui-link t-small" onClick={() => setToast('')}>Dismiss</button>}>
          {toast}
        </Notice>
      )}
      {capped && (
        <Notice className="mb-6" title={`Showing the ${ACCOUNT_CAP} most active accounts`}>
          The server returns accounts ranked by XP. Newer accounts with little XP may not appear in this list yet.
        </Notice>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          label="Filter by role"
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: 'All', count: counts.all },
            { value: 'learners', label: 'Learners', count: counts.learners },
            { value: 'employers', label: 'Employers', count: counts.employers },
            { value: 'educators', label: 'Educators', count: counts.educators },
            { value: 'staff', label: 'Staff', count: counts.staff },
          ]}
        />
        <div className="lg:w-80">
          <label htmlFor="user-search" className="visually-hidden">Search users</label>
          <Input id="user-search" icon={Search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or email" />
        </div>
      </div>

      <div className="mt-6">
        {accounts === undefined ? (
          <div className="flex flex-col gap-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-16" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Users}
            title={list.length ? 'No one matches' : 'No accounts yet'}
            description={list.length ? 'Try another name, email or role.' : 'Share the sign-up link to invite the first members.'}
            action={list.length ? <Button variant="secondary" onClick={() => { setQuery(''); setFilter('all'); }}>Clear filters</Button> : undefined}
          />
        ) : (
          <Card>
            <ul>
              {shown.map((a, i) => {
                const self = a.userId === session?.userId;
                return (
                  <li key={a._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5 sm:px-5" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <Avatar name={a.name} src={a.avatarUrl} size={40} />
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="flex items-center gap-2">
                        <Link to={`/profile/${a.userId}`} className="ui-link-quiet truncate" style={{ fontWeight: 600 }}>{a.name}</Link>
                        {self && <span className="shrink-0 t-caption">(you)</span>}
                      </p>
                      <p className="truncate t-caption">{a.email || 'No email'}, joined {formatDate(a._creationTime)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={ROLE_TONE[a.role]}>{ROLE_LABEL[a.role]}</Badge>
                      {a.status !== 'active' && <Badge tone="danger">{a.status === 'banned' ? 'Banned' : 'Suspended'}</Badge>}
                      {a.badge && <Badge>{a.badge}</Badge>}
                      <span className="num t-small t-muted">{a.xp.toLocaleString('en-GB')} XP</span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={UserCog}
                      onClick={() => openRole(a)}
                      disabled={self || a.role === 'ADMIN'}
                      title={self ? 'You cannot change your own role' : a.role === 'ADMIN' ? 'Admin roles are managed on the server' : undefined}
                    >
                      Change role
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Change ${editing.name}'s role` : 'Change role'}
        description="Their menus and permissions change the next time they load FINODIV."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
            <Button onClick={saveRole} loading={saving} disabled={!editing || nextRole === editing.role}>Save role</Button>
          </>
        }
      >
        {editing && (
          <fieldset className="flex flex-col gap-2">
            <legend className="visually-hidden">Role</legend>
            {ASSIGNABLE.map(opt => {
              const checked = nextRole === opt.role;
              return (
                <label
                  key={opt.role}
                  className="flex cursor-pointer items-start gap-3 p-3.5"
                  style={{
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${checked ? 'var(--color-accent)' : 'var(--color-border)'}`,
                    background: checked ? 'var(--color-accent-soft)' : 'transparent',
                  }}
                >
                  <input type="radio" name="role" value={opt.role} checked={checked} onChange={() => setNextRole(opt.role)} className="mt-1" style={{ accentColor: 'var(--color-accent-solid)' }} />
                  <span>
                    <span className="block" style={{ fontWeight: 600 }}>
                      {opt.label}{opt.role === editing.role || (editing.role === 'GUEST' && opt.role === 'LEARNER') ? <span className="t-caption" style={{ fontWeight: 400 }}> (current)</span> : null}
                    </span>
                    <span className="block t-small t-secondary">{opt.description}</span>
                  </span>
                </label>
              );
            })}
            {error && <Notice tone="danger" className="mt-2">{error}</Notice>}
          </fieldset>
        )}
      </Dialog>
    </div>
  );
};

export default ManageUsers;
