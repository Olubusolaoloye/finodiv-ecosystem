import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { BookOpen, CircleAlert, CircleCheck, Download, RefreshCw } from 'lucide-react';
import { convex } from '../services/convex';
import { sessionToken } from '../services/session';
import { api as convexApi } from '../convex/_generated/api';
import { Avatar, Button, ButtonLink, Card, EmptyState, Notice, PageHeader, SectionHeader, Skeleton, Stat } from '../components/ds';
import { formatDate, plural, relativeTime } from '../lib/format';

type Account = FunctionReturnType<typeof convexApi.profiles.listAccounts>[number];
type PublishedCourse = FunctionReturnType<typeof convexApi.courses.listPublished>[number];

// The server returns at most this many accounts, ordered by XP.
const ACCOUNT_CAP = 500;
const WEEK = 7 * 24 * 60 * 60 * 1000;

const ROLE_GROUPS: Array<{ label: string; roles: string[] }> = [
  { label: 'Learners', roles: ['LEARNER', 'GUEST'] },
  { label: 'Employers', roles: ['EMPLOYER'] },
  { label: 'Educators', roles: ['EDUCATOR'] },
  { label: 'Admins and moderators', roles: ['ADMIN', 'MOD'] },
];

const ROLE_LABEL: Record<string, string> = {
  LEARNER: 'Learner', GUEST: 'Learner', EMPLOYER: 'Employer', EDUCATOR: 'Educator', ADMIN: 'Admin', MOD: 'Moderator',
};

interface Snapshot {
  accounts: Account[] | null;
  courses: PublishedCourse[] | null;
  openRoles: number | null;
  rooms: number | null;
  responseMs: number | null;
  checkedAt: number;
}

// Quote every cell and neutralise values a spreadsheet would run as a formula.
const csvCell = (value: unknown) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** A name, a figure and a bar per row; the bar is decoration, the text carries the value. */
const BarRow: React.FC<{ label: React.ReactNode; figure: React.ReactNode; share: number }> = ({ label, figure, share }) => (
  <li>
    <div className="flex items-baseline justify-between gap-4">
      <span className="min-w-0 truncate t-small" style={{ fontWeight: 500, color: 'var(--color-text-primary)' }}>{label}</span>
      <span className="num shrink-0 t-small t-secondary">{figure}</span>
    </div>
    <div aria-hidden className="mt-1.5 h-2 overflow-hidden" style={{ borderRadius: 999, background: 'var(--color-accent-soft)' }}>
      <div style={{ height: '100%', width: `${Math.max(share > 0 ? 2 : 0, Math.min(100, share * 100))}%`, borderRadius: 999, background: 'var(--color-accent-solid)' }} />
    </div>
  </li>
);

const AdminDashboard: React.FC = () => {
  const [data, setData] = useState<Snapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const waiting = useQuery(convexApi.reviews.pendingCount, { sessionToken: sessionToken() }) ?? 0;

  const load = useCallback(async () => {
    setRefreshing(true);
    const started = performance.now();
    const [accounts, courses, jobs, rooms] = await Promise.allSettled([
      convex.query(convexApi.profiles.listAccounts, { sessionToken: sessionToken(), limit: ACCOUNT_CAP }),
      convex.query(convexApi.courses.listPublished, { limit: 100 }),
      convex.query(convexApi.jobs.listActive, { limit: 100 }),
      convex.query(convexApi.community.listRooms, {}),
    ]);
    const elapsed = Math.round(performance.now() - started);
    const reachable = [accounts, courses, jobs, rooms].some(r => r.status === 'fulfilled');
    setData({
      accounts: accounts.status === 'fulfilled' ? accounts.value : null,
      courses: courses.status === 'fulfilled' ? courses.value : null,
      openRoles: jobs.status === 'fulfilled' ? jobs.value.length : null,
      rooms: rooms.status === 'fulfilled' ? rooms.value.length : null,
      responseMs: reachable ? elapsed : null,
      checkedAt: Date.now(),
    });
    setRefreshing(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const accounts = data?.accounts ?? [];
  const courses = data?.courses ?? [];
  const capped = accounts.length >= ACCOUNT_CAP;
  const countLabel = (n: number) => (capped ? `${n}+` : n.toLocaleString('en-GB'));

  const newThisWeek = useMemo(() => accounts.filter(a => Date.now() - a._creationTime < WEEK).length, [accounts]);
  const newest = useMemo(() => [...accounts].sort((a, b) => b._creationTime - a._creationTime).slice(0, 6), [accounts]);
  const byRole = useMemo(() => ROLE_GROUPS.map(g => ({ ...g, count: accounts.filter(a => g.roles.includes(a.role)).length })), [accounts]);
  const enrolments = courses.reduce((sum, c) => sum + (c.enrolledCount || 0), 0);
  const topCourses = useMemo(() => [...courses].sort((a, b) => b.enrolledCount - a.enrolledCount).slice(0, 5), [courses]);
  const topMax = Math.max(1, ...topCourses.map(c => c.enrolledCount));

  const exportAccounts = () => {
    const rows = [
      ['Name', 'Email', 'Role', 'XP', 'Joined'].map(csvCell).join(','),
      ...accounts.map(a => [a.name, a.email, ROLE_LABEL[a.role] ?? a.role, a.xp, new Date(a._creationTime).toISOString().slice(0, 10)].map(csvCell).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `finodiv-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const loading = data === null;
  const dash = (v: React.ReactNode) => (loading ? '–' : v);

  return (
    <div className="ui-page">
      <PageHeader
        title="Overview"
        description="Live figures from the FINODIV database."
        actions={
          <>
            <Button variant="secondary" icon={RefreshCw} onClick={load} loading={refreshing && !loading}>Refresh</Button>
            <Button variant="secondary" icon={Download} onClick={exportAccounts} disabled={!accounts.length}>Export accounts</Button>
          </>
        }
      />

      {waiting > 0 && (
        <Notice
          className="mb-6"
          title={`${plural(waiting, 'item')} waiting for review`}
          action={<ButtonLink to="/admin/reviews" size="sm">Open reviews</ButtonLink>}
        >
          New courses and job posts stay hidden until you approve them.
        </Notice>
      )}

      {capped && (
        <Notice className="mb-6" title={`Showing the ${ACCOUNT_CAP} most active accounts`}>
          The server returns accounts ranked by XP, so account figures here cover those {ACCOUNT_CAP} only.
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Accounts" value={dash(data?.accounts ? countLabel(accounts.length) : 'Unavailable')} hint={data?.accounts ? `${newThisWeek} joined in the last 7 days` : undefined} />
        <Stat label="Published courses" value={dash(data?.courses ? courses.length : 'Unavailable')} hint={data?.courses ? `${courses.filter(c => c.price === 0).length} free` : undefined} />
        <Stat label="Enrolments" value={dash(data?.courses ? enrolments.toLocaleString('en-GB') : 'Unavailable')} hint="Across published courses" />
        <Stat label="Open job roles" value={dash(data?.openRoles ?? 'Unavailable')} hint={data?.rooms !== null && data?.rooms !== undefined ? plural(data.rooms, 'chat room') : undefined} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card className="p-5 sm:p-6">
            <SectionHeader
              title="Most-enrolled courses"
              description="Published courses ranked by learners enrolled."
              action={<Link to="/admin/courses" className="ui-link t-small">Manage courses</Link>}
            />
            {loading ? (
              <div className="flex flex-col gap-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
            ) : topCourses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No published courses yet"
                description="Courses appear here once an educator publishes them."
                action={<ButtonLink to="/educator/upload" variant="secondary">Create a course</ButtonLink>}
              />
            ) : (
              <ol className="flex flex-col gap-4">
                {topCourses.map(c => (
                  <BarRow
                    key={c._id}
                    label={<Link to={`/courses/${c._id}`} className="ui-link-quiet">{c.title}</Link>}
                    figure={plural(c.enrolledCount, 'learner')}
                    share={c.enrolledCount / topMax}
                  />
                ))}
              </ol>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionHeader
              title="Accounts by role"
              description={capped ? `Out of the ${ACCOUNT_CAP} most active accounts.` : 'Every account on the platform.'}
              action={<Link to="/admin/users" className="ui-link t-small">Manage users</Link>}
            />
            {loading ? (
              <div className="flex flex-col gap-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
            ) : (
              <ul className="flex flex-col gap-4">
                {byRole.map(g => (
                  <BarRow
                    key={g.label}
                    label={g.label}
                    figure={`${g.count.toLocaleString('en-GB')}${accounts.length ? ` (${Math.round((g.count / accounts.length) * 100)}%)` : ''}`}
                    share={accounts.length ? g.count / accounts.length : 0}
                  />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="p-5 sm:p-6">
            <SectionHeader title="Newest accounts" />
            {loading ? (
              <div className="flex flex-col gap-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
            ) : newest.length === 0 ? (
              <p className="t-small t-muted">No accounts yet.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {newest.map(a => (
                  <li key={a._id}>
                    <Link to={`/profile/${a.userId}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 ui-row-button" style={{ textDecoration: 'none' }}>
                      <Avatar name={a.name} src={a.avatarUrl} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate t-small" style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{a.name}</span>
                        <span className="block truncate t-caption">{ROLE_LABEL[a.role] ?? 'Member'}, joined {relativeTime(a._creationTime)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionHeader title="Backend" description="A live check against the Convex database." />
            {loading ? (
              <Skeleton className="h-12" />
            ) : data.responseMs !== null ? (
              <div className="flex items-start gap-3">
                <CircleCheck size={20} aria-hidden style={{ color: 'var(--color-success)', marginTop: 1 }} />
                <div>
                  <p style={{ fontWeight: 600 }}>Reachable</p>
                  <p className="t-small t-secondary">Answered four queries in {data.responseMs.toLocaleString('en-GB')} ms.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <CircleAlert size={20} aria-hidden style={{ color: 'var(--color-danger)', marginTop: 1 }} />
                <div>
                  <p style={{ fontWeight: 600 }}>Not reachable</p>
                  <p className="t-small t-secondary">None of the checks answered. Check the Convex dashboard, then refresh.</p>
                </div>
              </div>
            )}
            {data && <p className="mt-4 t-caption">Checked {formatDate(data.checkedAt)} at {new Date(data.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
          </Card>

          {!loading && (data.accounts === null || data.courses === null) && (
            <Notice tone="warning" title="Some figures did not load">
              The {[data.accounts === null && 'account', data.courses === null && 'course'].filter(Boolean).join(' and ')} figures are missing. Refresh to try again.
            </Notice>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
