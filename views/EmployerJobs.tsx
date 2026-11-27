import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { Briefcase, ChevronDown, MapPin, MessagesSquare, Plus, Users } from 'lucide-react';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { convex } from '../services/convex';
import { errorMessage } from '../services/errors';
import { sessionToken } from '../services/session';
import { Avatar, Badge, Button, ButtonLink, Card, Dialog, EmptyState, Notice, Select, Skeleton, Spinner } from '../components/ds';
import { formatDate, plural } from '../lib/format';

type AppStatus = 'pending' | 'reviewed' | 'accepted' | 'rejected';

const STATUS_LABEL: Record<AppStatus, string> = {
  pending: 'New',
  reviewed: 'Reviewed',
  accepted: 'Accepted',
  rejected: 'Rejected',
};

const TYPE_LABEL: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

const Applicants: React.FC<{ jobId: Id<'jobs'>; employerId: string }> = ({ jobId, employerId }) => {
  const applicants = useQuery(api.jobs.listApplicants, { sessionToken: sessionToken(), jobId });
  const [error, setError] = useState('');

  const setStatus = async (applicationId: Id<'jobApplications'>, status: AppStatus) => {
    setError('');
    try {
      await convex.mutation(api.jobs.updateApplicationStatus, { sessionToken: sessionToken(), applicationId, status });
    } catch (e) {
      setError(errorMessage(e, 'The status was not saved. Try again.'));
    }
  };

  if (applicants === undefined) {
    return <div className="flex justify-center py-6"><Spinner label="Loading applicants" /></div>;
  }
  if (applicants.length === 0) {
    return <p className="pt-4 t-small t-muted">No one has applied yet. Applications appear here as they come in.</p>;
  }
  return (
    <div className="flex flex-col gap-3 pt-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {applicants.map(a => {
        const selectId = `status-${a._id}`;
        return (
          <div key={a._id} className="p-4" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-deep)', border: '1px solid var(--color-border)' }}>
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name={a.name} src={a.avatarUrl} size={38} />
              <div className="min-w-0 flex-1 basis-36">
                <Link to={`/profile/${a.userId}`} className="ui-link-quiet block truncate" style={{ fontWeight: 600 }}>{a.name}</Link>
                <p className="t-caption">Applied {formatDate(a._creationTime)}</p>
              </div>
              <label htmlFor={selectId} className="visually-hidden">Status for {a.name}</label>
              <Select id={selectId} value={a.status} onChange={e => setStatus(a._id, e.target.value as AppStatus)} className="w-auto" style={{ minWidth: 130 }}>
                {(Object.keys(STATUS_LABEL) as AppStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </Select>
              <ButtonLink size="sm" icon={MessagesSquare} to={`/community?with=${encodeURIComponent(a.userId)}&job=${jobId}`}>Message</ButtonLink>
            </div>
            {a.coverLetter && <p className="mt-3 t-small t-secondary" style={{ whiteSpace: 'pre-wrap' }}>{a.coverLetter}</p>}
          </div>
        );
      })}
    </div>
  );
};

const EmployerJobs: React.FC<{ employerId: string; onPost: () => void }> = ({ employerId, onPost }) => {
  const postings = useQuery(api.jobs.listMyPostings, { sessionToken: sessionToken() });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [closing, setClosing] = useState<{ id: Id<'jobs'>; title: string; inReview: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirmClose = async () => {
    if (!closing) return;
    setBusy(true);
    setError('');
    try {
      await convex.mutation(api.jobs.closeJob, { sessionToken: sessionToken(), id: closing.id });
      setClosing(null);
    } catch (e) {
      setError(errorMessage(e, 'The role was not closed. Try again.'));
    }
    setBusy(false);
  };

  if (postings === undefined) {
    return <div className="flex flex-col gap-3">{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-24" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>;
  }

  if (postings.length === 0) {
    return (
      <EmptyState
        icon={Briefcase}
        title="You have not posted a role yet"
        description="Post a role and FINODIV learners can apply with their profile, courses and certificates."
        action={<Button icon={Plus} onClick={onPost}>Post a role</Button>}
      />
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {postings.map(job => {
          const open = expanded === job._id;
          const panelId = `applicants-${job._id}`;
          const inReview = job.review === 'pending';
          const declined = job.review === 'declined';
          return (
            <Card key={job._id} className="p-5" style={job.isActive || inReview ? undefined : { opacity: 0.7 }}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate" style={{ fontFamily: 'var(--font-sans)', fontSize: 16, fontWeight: 600 }}>{job.title}</h3>
                    {inReview ? <Badge tone="info">In review</Badge>
                      : declined ? <Badge tone="danger">Not approved</Badge>
                      : job.isActive ? <Badge tone="success">Open</Badge>
                      : <Badge>Closed</Badge>}
                  </div>
                  <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 t-caption">
                    {job.company}, <MapPin size={13} aria-hidden /> {job.location}, {TYPE_LABEL[job.type] ?? job.type}
                  </p>
                </div>
                {!inReview && !declined && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Users}
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setExpanded(open ? null : job._id)}
                  >
                    {plural(job.applicantCount, 'applicant')}
                    <ChevronDown size={15} aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 0.15s ease' }} />
                  </Button>
                )}
                {(job.isActive || inReview) && (
                  <Button size="sm" variant="ghost" onClick={() => { setClosing({ id: job._id, title: job.title, inReview }); setError(''); }}>
                    {inReview ? 'Withdraw' : 'Close role'}
                  </Button>
                )}
              </div>
              {inReview && <p className="mt-3 t-small t-secondary">An admin checks every new role before it goes on the jobs board. You will get the result in Chats.</p>}
              {declined && job.reviewNote && (
                <p className="mt-3 p-3 t-small" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-danger-soft)', color: 'var(--color-text-primary)', whiteSpace: 'pre-line' }}>
                  <span style={{ fontWeight: 600 }}>Why it was not approved: </span>{job.reviewNote}
                </p>
              )}
              {open && <div id={panelId}><Applicants jobId={job._id} employerId={employerId} /></div>}
            </Card>
          );
        })}
      </div>

      <Dialog
        open={!!closing}
        onClose={() => setClosing(null)}
        title={closing?.inReview ? 'Withdraw this role?' : 'Close this role?'}
        description={closing
          ? closing.inReview
            ? `"${closing.title}" leaves the review queue and will not go on the jobs board. You can post it again later.`
            : `"${closing.title}" leaves the jobs board and stops taking applications. You cannot reopen it, but you keep its applicants.`
          : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setClosing(null)} disabled={busy}>{closing?.inReview ? 'Keep it in review' : 'Keep it open'}</Button>
            <Button variant="danger" onClick={confirmClose} loading={busy}>{closing?.inReview ? 'Withdraw role' : 'Close role'}</Button>
          </>
        }
      >
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </Dialog>
    </>
  );
};

export default EmployerJobs;
