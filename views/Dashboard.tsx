import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { BookOpen, Briefcase, Compass, MessagesSquare, PlayCircle, Plus, ShieldCheck, Trophy, Users } from 'lucide-react';
import { UserRole } from '../types';
import { api } from '../services/backend';
import { getSession, sessionToken } from '../services/session';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import { Badge, ButtonLink, Card, EmptyState, Progress, SectionHeader, Skeleton, Stat } from '../components/ds';
import { firstName, formatDate, greeting, levelFromXp, plural } from '../lib/format';

interface Enrollment { courseId: string; progress: number; course: { title: string; category: string } | null }

const todayLabel = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

const NextStep: React.FC<{ to: string; icon: LucideIcon; title: string; body: string }> = ({ to, icon: Icon, title, body }) => (
  <Link to={to} className="ui-card ui-card--interactive flex items-start gap-4 p-5">
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
      <Icon size={19} aria-hidden />
    </span>
    <span className="min-w-0">
      <span className="block" style={{ fontWeight: 600 }}>{title}</span>
      <span className="mt-0.5 block t-small t-muted">{body}</span>
    </span>
  </Link>
);

const DashboardSkeleton: React.FC = () => (
  <div className="ui-page" aria-busy="true">
    <Skeleton className="h-4 w-40" />
    <Skeleton className="mt-3 h-9 w-72" />
    <div className="mt-8 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Skeleton className="h-56" style={{ borderRadius: 'var(--radius-lg)' }} />
      <Skeleton className="h-56" style={{ borderRadius: 'var(--radius-lg)' }} />
    </div>
    <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" style={{ borderRadius: 'var(--radius-lg)' }} />)}
    </div>
  </div>
);

/* ── Learner ──────────────────────────────────────────────────────── */

const LearnerDashboard: React.FC<{ userId: string; email: string }> = ({ userId, email }) => {
  const [data, setData] = useState<{
    name: string; xp: number; enrollments: Enrollment[]; certificates: number; unclaimed: number; applications: number;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      convex.query(convexApi.profiles.getByUserId, { userId }).catch(() => null),
      api.getEnrollments(userId),
      api.getCertificates(userId),
      api.getUserApplications(),
    ]).then(([profile, enrollments, certs, apps]) => {
      if (!alive) return;
      setData({
        name: profile?.name || email.split('@')[0] || '',
        xp: profile?.xp ?? 0,
        enrollments: enrollments as Enrollment[],
        certificates: certs.filter(c => c.status === 'minted').length,
        unclaimed: certs.filter(c => c.status === 'unclaimed').length,
        applications: apps.length,
      });
    });
    return () => { alive = false; };
  }, [userId, email]);

  if (!data) return <DashboardSkeleton />;

  const { level, into, toNext, pct } = levelFromXp(data.xp);
  const inProgress = data.enrollments.filter(e => e.progress < 100).sort((a, b) => b.progress - a.progress);
  const current = inProgress[0];
  const completed = data.enrollments.filter(e => e.progress >= 100).length;

  return (
    <div className="ui-page">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-small t-muted">{todayLabel()}</p>
          <h1 className="t-title mt-1">{greeting()}{data.name ? `, ${firstName(data.name)}` : ''}</h1>
        </div>
        <ButtonLink to="/courses" variant="secondary" icon={BookOpen}>Browse courses</ButtonLink>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="flex flex-col p-6 sm:p-7">
          {current ? (
            <>
              <p className="t-small t-muted">Continue learning</p>
              <h2 className="mt-2" style={{ fontSize: 'clamp(1.375rem, 2.2vw, 1.75rem)', letterSpacing: '-0.02em' }}>
                {current.course?.title ?? 'Your course'}
              </h2>
              {current.course?.category && <p className="mt-1 t-small t-muted">{current.course.category}</p>}
              <div className="mt-6 flex items-center gap-4">
                <Progress value={current.progress} label="Course progress" className="flex-1" height={8} />
                <span className="num t-small" style={{ fontWeight: 600 }}>{current.progress}%</span>
              </div>
              <div className="mt-auto flex flex-wrap gap-3 pt-7">
                <ButtonLink to={`/learning/${current.courseId}`} icon={PlayCircle}>{current.progress > 0 ? 'Resume course' : 'Start course'}</ButtonLink>
                <ButtonLink to={`/courses/${current.courseId}`} variant="ghost">Course details</ButtonLink>
              </div>
            </>
          ) : data.enrollments.length ? (
            <>
              <p className="t-small t-muted">All caught up</p>
              <h2 className="mt-2" style={{ fontSize: 26, letterSpacing: '-0.02em' }}>You have finished every course you enrolled on.</h2>
              <p className="mt-2 t-secondary">Claim your certificates, then pick the next skill to learn.</p>
              <div className="mt-auto flex flex-wrap gap-3 pt-7">
                <ButtonLink to="/certificates">View certificates</ButtonLink>
                <ButtonLink to="/courses" variant="ghost">Find another course</ButtonLink>
              </div>
            </>
          ) : (
            <>
              <p className="t-small t-muted">Get started</p>
              <h2 className="mt-2" style={{ fontSize: 26, letterSpacing: '-0.02em' }}>Pick your first course</h2>
              <p className="mt-2 t-secondary" style={{ maxWidth: '52ch' }}>
                Every course shows its level, length and price. Not sure where to begin? The Career Compass matches you with a path in about two minutes.
              </p>
              <div className="mt-auto flex flex-wrap gap-3 pt-7">
                <ButtonLink to="/courses">Browse courses</ButtonLink>
                <ButtonLink to="/career-compass" variant="secondary" icon={Compass}>Take the Career Compass</ButtonLink>
              </div>
            </>
          )}
        </Card>

        <Card className="p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <p className="t-small t-muted">Your level</p>
            <Trophy size={18} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
          </div>
          <p className="num mt-2" style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>Level {level}</p>
          <p className="num t-small t-secondary mt-1">{data.xp.toLocaleString('en-GB')} XP in total</p>
          <Progress value={pct} label="Progress to the next level" className="mt-6" height={8} />
          <p className="num mt-2 t-caption">{into} of 500 XP this level. {toNext} XP to level {level + 1}.</p>
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Courses enrolled" value={data.enrollments.length} />
        <Stat label="Courses completed" value={completed} />
        <Stat label="Certificates" value={data.certificates} hint={data.unclaimed ? `${data.unclaimed} ready to claim` : undefined} />
        <Stat label="Job applications" value={data.applications} />
      </div>

      <section className="mt-12" aria-labelledby="my-courses">
        <SectionHeader title={<span id="my-courses">My courses</span>} action={<Link to="/courses" className="ui-link t-small">Browse more</Link>} />
        {data.enrollments.length ? (
          <Card>
            <ul>
              {data.enrollments.map((e, i) => {
                const done = e.progress >= 100;
                return (
                  <li key={e.courseId} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <div className="min-w-0 flex-1 basis-56">
                      <Link to={`/courses/${e.courseId}`} className="ui-link block truncate" style={{ color: 'var(--color-text-primary)', fontWeight: 600 }}>
                        {e.course?.title ?? 'Course'}
                      </Link>
                      {e.course?.category && <p className="t-caption">{e.course.category}</p>}
                    </div>
                    <div className="flex basis-48 items-center gap-3">
                      {done ? <Badge tone="success">Completed</Badge> : (
                        <>
                          <Progress value={e.progress} label={`${e.course?.title ?? 'Course'} progress`} className="flex-1" />
                          <span className="num t-caption w-9 text-right">{e.progress}%</span>
                        </>
                      )}
                    </div>
                    <ButtonLink size="sm" variant={done ? 'secondary' : 'primary'} to={`/learning/${e.courseId}`}>
                      {done ? 'Review' : e.progress > 0 ? 'Resume' : 'Start'}
                    </ButtonLink>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <EmptyState icon={BookOpen} title="You have not enrolled on a course yet" description="Courses you enrol on appear here with your progress." action={<ButtonLink to="/courses">Browse courses</ButtonLink>} />
        )}
      </section>

      <section className="mt-12" aria-labelledby="next-steps">
        <SectionHeader title={<span id="next-steps">Next steps</span>} />
        <div className="grid gap-4 md:grid-cols-3">
          <NextStep to="/career-compass" icon={Compass} title="Career Compass" body="Find the career path that suits how you like to work." />
          <NextStep to="/jobs" icon={Briefcase} title="Jobs board" body="Browse open roles and apply with a cover letter." />
          <NextStep to="/community" icon={MessagesSquare} title="Chats" body="Ask questions and share progress with other learners." />
        </div>
      </section>
    </div>
  );
};

/* ── Employer ─────────────────────────────────────────────────────── */

interface EmployerJob { _id: string; title: string; location: string; type: string; isActive: boolean; review?: 'pending' | 'declined'; _creationTime: number; applications: number; pending: number }

const EmployerDashboard: React.FC<{ userId: string; email: string }> = ({ userId, email }) => {
  const [state, setState] = useState<{ name: string; jobs: EmployerJob[] } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [profile, jobs] = await Promise.all([
        convex.query(convexApi.profiles.getByUserId, { userId }).catch(() => null),
        convex.query(convexApi.jobs.listMyPostings, { sessionToken: sessionToken() }).catch(() => []),
      ]);
      const withApps = await Promise.all(jobs.map(async job => {
        const apps = await convex.query(convexApi.jobs.getApplicationsForJob, { sessionToken: sessionToken(), jobId: job._id }).catch(() => []);
        return { ...job, _id: job._id as string, applications: apps.length, pending: apps.filter(a => a.status === 'pending').length };
      }));
      if (alive) setState({ name: profile?.name || email.split('@')[0] || '', jobs: withApps.sort((a, b) => b._creationTime - a._creationTime) });
    })();
    return () => { alive = false; };
  }, [userId, email]);

  if (!state) return <DashboardSkeleton />;

  const open = state.jobs.filter(j => j.isActive);
  const totalApps = state.jobs.reduce((s, j) => s + j.applications, 0);
  const pending = state.jobs.reduce((s, j) => s + j.pending, 0);

  return (
    <div className="ui-page">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-small t-muted">{todayLabel()}</p>
          <h1 className="t-title mt-1">{greeting()}{state.name ? `, ${firstName(state.name)}` : ''}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/talent" variant="secondary" icon={Users}>Find talent</ButtonLink>
          <ButtonLink to="/jobs" state={{ post: true }} icon={Plus}>Post a role</ButtonLink>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Open roles" value={open.length} />
        <Stat label="Applications received" value={totalApps} />
        <Stat label="New applications" value={pending} className="col-span-2 lg:col-span-1" />
      </div>

      <section className="mt-12" aria-labelledby="your-roles">
        <SectionHeader title={<span id="your-roles">Your roles</span>} action={<Link to="/jobs" className="ui-link t-small">Open the jobs board</Link>} />
        {state.jobs.length ? (
          <Card>
            <ul>
              {state.jobs.map((job, i) => (
                <li key={job._id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate" style={{ fontWeight: 600 }}>{job.title}</p>
                    <p className="t-caption">{job.location}, {job.type}. Posted {formatDate(job._creationTime)}</p>
                  </div>
                  <span className="num t-small t-secondary">{plural(job.applications, 'application')}</span>
                  {job.review === 'pending' ? <Badge tone="info">In review</Badge> : job.review === 'declined' ? <Badge tone="danger">Not approved</Badge> : job.isActive ? <Badge tone="success">Open</Badge> : <Badge>Closed</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <EmptyState
            icon={Briefcase}
            title="You have not posted a role yet"
            description="An admin checks each role you post, then it goes on the FINODIV jobs board and applications arrive here."
            action={<ButtonLink to="/jobs" state={{ post: true }} icon={Plus}>Post a role</ButtonLink>}
          />
        )}
      </section>

      <section className="mt-12" aria-labelledby="employer-next">
        <SectionHeader title={<span id="employer-next">Next steps</span>} />
        <div className="grid gap-4 md:grid-cols-3">
          <NextStep to="/verification" icon={ShieldCheck} title="Verify your company" body="Send your company details to the FINODIV team for review." />
          <NextStep to="/talent" icon={Users} title="Search talent" body="Browse learner profiles by skill, XP and completed courses." />
          <NextStep to="/community" icon={MessagesSquare} title="Chats" body="Introduce your company in the learner chats." />
        </div>
      </section>
    </div>
  );
};

const Dashboard: React.FC<{ role: UserRole }> = ({ role }) => {
  const session = getSession();
  if (!session) return <DashboardSkeleton />;
  return role === UserRole.EMPLOYER
    ? <EmployerDashboard userId={session.userId} email={session.email ?? ''} />
    : <LearnerDashboard userId={session.userId} email={session.email ?? ''} />;
};

export default Dashboard;
