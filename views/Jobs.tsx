import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { Briefcase, CheckCircle2, Clock, MapPin, MessagesSquare, Plus, Search, Wallet } from 'lucide-react';
import { UserRole } from '../types';
import { getSession } from '../services/session';
import { convex } from '../services/convex';
import { errorMessage } from '../services/errors';
import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import EmployerJobs from './EmployerJobs';
import {
  Avatar, Badge, Button, ButtonLink, Card, Dialog, EmptyState, Field, Input, Notice, PageHeader, Select, Skeleton, Tabs, Textarea,
} from '../components/ds';
import { formatDate, plural, relativeTime } from '../lib/format';

type WorkType = 'remote' | 'hybrid' | 'onsite';

interface Job {
  _id: Id<'jobs'>;
  _creationTime: number;
  title: string;
  company: string;
  location: string;
  type: WorkType;
  salaryRange?: string;
  description: string;
  skills: string[];
  deadline?: number;
  postedBy?: string;
}

const TYPE_LABEL: Record<WorkType, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

const EMPTY_FORM = { title: '', company: '', location: '', type: 'remote' as WorkType, salaryRange: '', skills: '', description: '', deadline: '' };

const chatLink = (job: Job) => `/community?with=${encodeURIComponent(job.postedBy ?? '')}&job=${job._id}`;

const Jobs: React.FC<{ role?: UserRole }> = ({ role }) => {
  const location = useLocation();
  const session = getSession();
  const userId = session?.userId ?? null;
  const canPost = role === UserRole.EMPLOYER || role === UserRole.ADMIN;

  const [tab, setTab] = useState<'mine' | 'browse'>(canPost ? 'mine' : 'browse');

  const active = useQuery(convexApi.jobs.listActive, {});
  const myApplications = useQuery(convexApi.jobs.getApplicationsForUser, session && !canPost ? { sessionToken: session.token } : 'skip');
  const jobs = useMemo(() => (active ? ([...active] as Job[]).sort((a, b) => b._creationTime - a._creationTime) : null), [active]);
  const applied = useMemo(() => new Set((myApplications ?? []).map(a => a.jobId as string)), [myApplications]);

  const [query, setQuery] = useState('');
  const [type, setType] = useState<'' | WorkType>('');
  const [skill, setSkill] = useState('');

  const [viewing, setViewing] = useState<Job | null>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [justApplied, setJustApplied] = useState(false);

  const [posting, setPosting] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [posted, setPosted] = useState('');

  useEffect(() => {
    if (canPost && (location.state as { post?: boolean } | null)?.post) setPosting(true);
  }, [canPost, location.state]);

  const skills = useMemo(() => Array.from(new Set((jobs ?? []).flatMap(j => j.skills))).sort(), [jobs]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (jobs ?? []).filter(j =>
      (!type || j.type === type) &&
      (!skill || j.skills.includes(skill)) &&
      (!q || [j.title, j.company, j.location, ...j.skills].some(v => v.toLowerCase().includes(q))),
    );
  }, [jobs, query, type, skill]);

  const openJob = (job: Job) => { setViewing(job); setCoverLetter(''); setApplyError(''); setJustApplied(false); };
  const openPost = () => { setPosting(true); setFormErrors({}); };

  const handleApply = async () => {
    if (!userId || !viewing) return;
    setApplying(true);
    setApplyError('');
    try {
      await convex.mutation(convexApi.jobs.applyToJob, { sessionToken: session!.token, jobId: viewing._id, coverLetter: coverLetter.trim() || undefined });
      setJustApplied(true);
    } catch (e) {
      setApplyError(errorMessage(e, 'Your application was not sent. Try again.'));
    }
    setApplying(false);
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!form.title.trim()) errors.title = 'Enter a job title.';
    if (!form.company.trim()) errors.company = 'Enter your company name.';
    if (!form.location.trim()) errors.location = 'Enter a city or country, or "Anywhere".';
    if (form.description.trim().length < 40) errors.description = 'Describe the role in at least 40 characters.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !validate()) return;
    setSaving(true);
    try {
      await convex.mutation(convexApi.jobs.createJob, {
        sessionToken: session!.token,
        title: form.title.trim(),
        company: form.company.trim(),
        location: form.location.trim(),
        type: form.type,
        salaryRange: form.salaryRange.trim() || undefined,
        description: form.description.trim(),
        skills: form.skills.split(',').map(s => s.trim()).filter(Boolean),
        deadline: form.deadline ? new Date(form.deadline).getTime() : undefined,
      });
      setPosted(form.title.trim());
      setForm(EMPTY_FORM);
      setPosting(false);
      setTab('mine');
    } catch (err) {
      setFormErrors({ form: errorMessage(err, 'The role could not be posted. Check your connection and try again.') });
    } finally {
      setSaving(false);
    }
  };

  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  const ownJob = (job: Job) => !!userId && job.postedBy === userId;
  const canApply = (job: Job) => !canPost && !ownJob(job) && !applied.has(job._id);

  return (
    <div className="ui-page">
      <PageHeader
        title="Jobs"
        description={canPost
          ? 'Post roles for FINODIV learners, review who applies and message candidates.'
          : 'Roles from companies hiring FINODIV learners. Your profile, with your courses and certificates, goes with every application.'}
        actions={canPost ? <Button icon={Plus} onClick={openPost}>Post a role</Button> : undefined}
      />

      {posted && (
        role === UserRole.ADMIN ? (
          <Notice tone="success" className="mb-6" title={`"${posted}" is live`} action={<button type="button" className="ui-link t-small" onClick={() => setPosted('')}>Dismiss</button>}>
            It now appears on the jobs board. Open its applicants below as they come in.
          </Notice>
        ) : (
          <Notice tone="info" className="mb-6" title={`"${posted}" was sent for review`} action={<button type="button" className="ui-link t-small" onClick={() => setPosted('')}>Dismiss</button>}>
            An admin checks every new role before it goes on the jobs board. You will get the result in Chats.
          </Notice>
        )
      )}

      {canPost && userId && (
        <Tabs
          className="mb-6"
          label="Job views"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'mine', label: 'Your roles' },
            { value: 'browse', label: 'All roles', count: jobs?.length },
          ]}
        />
      )}

      {canPost && userId && tab === 'mine' ? (
        <EmployerJobs employerId={userId} onPost={openPost} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <label htmlFor="job-search" className="visually-hidden">Search jobs</label>
              <Input id="job-search" icon={Search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by title, company, place or skill" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <div>
                <label htmlFor="job-type" className="visually-hidden">Work type</label>
                <Select id="job-type" value={type} onChange={e => setType(e.target.value as '' | WorkType)} className="sm:w-40">
                  <option value="">Any work type</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </Select>
              </div>
              <div>
                <label htmlFor="job-skill" className="visually-hidden">Skill</label>
                <Select id="job-skill" value={skill} onChange={e => setSkill(e.target.value)} className="sm:w-44" disabled={!skills.length}>
                  <option value="">Any skill</option>
                  {skills.map(s => <option key={s} value={s}>{s}</option>)}
                </Select>
              </div>
            </div>
          </div>

          <p className="mt-6 t-small t-muted" aria-live="polite">
            {jobs === null ? 'Loading roles' : plural(results.length, 'open role')}
          </p>

          <div className="mt-4 flex flex-col gap-3">
            {jobs === null && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36" style={{ borderRadius: 'var(--radius-lg)' }} />)}

            {results.map(job => (
              <Card key={job._id} className="p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <Avatar name={job.company} size={44} square />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em', fontFamily: 'var(--font-sans)' }}>{job.title}</h2>
                        <p className="t-small t-secondary">{job.company}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {job.postedBy && userId && !ownJob(job) && !canPost && (
                          <ButtonLink size="sm" variant="secondary" icon={MessagesSquare} to={chatLink(job)}>Message</ButtonLink>
                        )}
                        {ownJob(job) ? (
                          <Badge tone="accent">Your posting</Badge>
                        ) : applied.has(job._id) ? (
                          <Badge tone="success" icon={CheckCircle2}>Applied</Badge>
                        ) : (
                          <Button size="sm" variant={canApply(job) ? 'primary' : 'secondary'} onClick={() => openJob(job)}>
                            {canApply(job) ? 'View and apply' : 'View role'}
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 t-caption">
                      <span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden />{job.location}, {TYPE_LABEL[job.type]}</span>
                      {job.salaryRange && <span className="inline-flex items-center gap-1.5"><Wallet size={14} aria-hidden />{job.salaryRange}</span>}
                      <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden />Posted {relativeTime(job._creationTime)}</span>
                    </div>
                    <p className="mt-3 t-small t-secondary line-clamp-2">{job.description}</p>
                    {job.skills.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {job.skills.map(s => <Badge key={s}>{s}</Badge>)}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}

            {jobs !== null && results.length === 0 && (
              <EmptyState
                icon={Briefcase}
                title={jobs.length ? 'No roles match those filters' : 'No open roles right now'}
                description={jobs.length ? 'Try another search term or clear the filters.' : canPost ? 'Post the first role and it will appear here for every learner.' : 'New roles appear here as soon as companies post them.'}
                action={jobs.length
                  ? <Button variant="secondary" onClick={() => { setQuery(''); setType(''); setSkill(''); }}>Clear filters</Button>
                  : canPost ? <Button icon={Plus} onClick={openPost}>Post a role</Button> : undefined}
              />
            )}
          </div>
        </>
      )}

      <Dialog
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.title ?? ''}
        description={viewing ? `${viewing.company}, ${viewing.location} (${TYPE_LABEL[viewing.type]})` : undefined}
        maxWidth={600}
        footer={viewing && !justApplied && canApply(viewing) ? (
          <>
            <Button variant="ghost" onClick={() => setViewing(null)}>Cancel</Button>
            <Button onClick={handleApply} loading={applying} disabled={!userId}>Send application</Button>
          </>
        ) : viewing && justApplied && viewing.postedBy ? (
          <>
            <Button variant="ghost" onClick={() => setViewing(null)}>Close</Button>
            <ButtonLink to={chatLink(viewing)} icon={MessagesSquare}>Open chat</ButtonLink>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setViewing(null)}>Close</Button>
        )}
      >
        {viewing && (
          justApplied ? (
            <Notice tone="success" title="Application sent">
              {viewing.company} can now see your application and your FINODIV profile.
              {viewing.postedBy ? ' We also started a chat with them so you can follow up.' : ''}
            </Notice>
          ) : (
            <div className="flex flex-col gap-5">
              {viewing.salaryRange && <p className="t-small"><span className="t-muted">Pay: </span>{viewing.salaryRange}</p>}
              {viewing.deadline && <p className="t-small"><span className="t-muted">Apply by: </span>{formatDate(viewing.deadline)}</p>}
              <p className="t-secondary" style={{ whiteSpace: 'pre-line', fontSize: 15 }}>{viewing.description}</p>
              {canApply(viewing) && (
                <Field label="Cover letter" htmlFor="cover-letter" optional hint="Say why the role suits you and link to work you are proud of. It is also sent to the employer as your first chat message.">
                  <Textarea id="cover-letter" rows={5} value={coverLetter} onChange={e => setCoverLetter(e.target.value)} />
                </Field>
              )}
              {applyError && <Notice tone="danger">{applyError}</Notice>}
            </div>
          )
        )}
      </Dialog>

      <Dialog
        open={posting}
        onClose={() => setPosting(false)}
        title="Post a role"
        description={role === UserRole.ADMIN
          ? 'The role goes live on the jobs board as soon as you post it.'
          : 'An admin checks the role, then it goes live on the jobs board.'}
        maxWidth={640}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPosting(false)}>Cancel</Button>
            <Button type="submit" form="post-role" loading={saving}>Post role</Button>
          </>
        }
      >
        <form id="post-role" onSubmit={handlePost} noValidate className="grid gap-5 sm:grid-cols-2">
          {formErrors.form && <Notice tone="danger" className="sm:col-span-2">{formErrors.form}</Notice>}
          <Field label="Job title" htmlFor="role-title" error={formErrors.title} className="sm:col-span-2">
            <Input id="role-title" value={form.title} onChange={set('title')} maxLength={120} placeholder="Junior smart contract engineer" aria-invalid={!!formErrors.title || undefined} />
          </Field>
          <Field label="Company" htmlFor="role-company" error={formErrors.company}>
            <Input id="role-company" value={form.company} onChange={set('company')} maxLength={120} autoComplete="organization" aria-invalid={!!formErrors.company || undefined} />
          </Field>
          <Field label="Location" htmlFor="role-location" error={formErrors.location}>
            <Input id="role-location" value={form.location} onChange={set('location')} maxLength={120} placeholder="Lagos, or Anywhere" aria-invalid={!!formErrors.location || undefined} />
          </Field>
          <Field label="Work type" htmlFor="role-type">
            <Select id="role-type" value={form.type} onChange={set('type')}>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </Select>
          </Field>
          <Field label="Pay" htmlFor="role-pay" optional>
            <Input id="role-pay" value={form.salaryRange} onChange={set('salaryRange')} maxLength={60} placeholder="₦400,000 to ₦600,000 a month" />
          </Field>
          <Field label="Skills" htmlFor="role-skills" optional hint="Separate skills with commas." className="sm:col-span-2">
            <Input id="role-skills" value={form.skills} onChange={set('skills')} placeholder="Solidity, Foundry, React" />
          </Field>
          <Field label="Description" htmlFor="role-description" error={formErrors.description} className="sm:col-span-2" hint="What the person will do, who they will work with and what you need from them.">
            <Textarea id="role-description" rows={6} value={form.description} onChange={set('description')} maxLength={5000} aria-invalid={!!formErrors.description || undefined} />
          </Field>
          <Field label="Closing date" htmlFor="role-deadline" optional>
            <Input id="role-deadline" type="date" value={form.deadline} onChange={set('deadline')} />
          </Field>
        </form>
      </Dialog>
    </div>
  );
};

export default Jobs;
