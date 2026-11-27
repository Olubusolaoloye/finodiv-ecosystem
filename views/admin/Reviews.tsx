import React, { useState } from 'react';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Briefcase, CircleCheck, ClipboardList, FileText, MapPin, PlayCircle, Wallet } from 'lucide-react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { getSession } from '../../services/session';
import { Badge, Button, Card, Dialog, EmptyState, Field, Notice, PageHeader, Skeleton, Tabs, Textarea } from '../../components/ds';
import { formatDate, formatNaira, plural, relativeTime, usdToNaira } from '../../lib/format';
import { photoForCategory, photoUrl } from '../../lib/images';

type Queue = FunctionReturnType<typeof api.reviews.queue>;
type PendingCourse = Queue['courses'][number];
type PendingJob = Queue['jobs'][number];
type Decision = { kind: 'course'; item: PendingCourse } | { kind: 'job'; item: PendingJob };

const TYPE_LABEL: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

const priceLabel = (usd: number) => (usd > 0 ? `${formatNaira(usdToNaira(usd))} ($${usd})` : 'Free');

const CourseThumb: React.FC<{ course: PendingCourse }> = ({ course }) => {
  const src = course.imageUrl && /^https:\/\//i.test(course.imageUrl) ? course.imageUrl : photoUrl(photoForCategory(course.category).id, 240, 150);
  return <img src={src} alt="" loading="lazy" className="h-20 w-32 shrink-0 object-cover" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-deep)' }} />;
};

const Reviews: React.FC = () => {
  const session = getSession();
  const queue = useQuery(api.reviews.queue, session ? { sessionToken: session.token } : 'skip');
  const [tab, setTab] = useState<'courses' | 'jobs'>('courses');
  const [preview, setPreview] = useState<Decision | null>(null);
  const [rejecting, setRejecting] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const courses = queue?.courses ?? [];
  const jobs = queue?.jobs ?? [];
  const token = session?.token ?? '';

  const approve = async (decision: Decision) => {
    setBusy(decision.item._id);
    setError('');
    try {
      if (decision.kind === 'course') {
        await convex.mutation(api.reviews.approveCourse, { sessionToken: token, courseId: decision.item._id as Id<'courses'> });
        setToast(`"${decision.item.title}" is live. We told ${decision.item.instructorName} in Chats.`);
      } else {
        await convex.mutation(api.reviews.approveJob, { sessionToken: token, jobId: decision.item._id as Id<'jobs'> });
        setToast(`"${decision.item.title}" is on the jobs board. We told ${decision.item.employerName} in Chats.`);
      }
      setPreview(null);
    } catch (e) {
      setError(errorMessage(e, 'That decision was not saved. Try again.'));
    }
    setBusy(null);
  };

  // Close the preview first so the two dialogs never stack.
  const openReject = (decision: Decision) => { setPreview(null); setRejecting(decision); setNote(''); setError(''); };

  const sendNote = async () => {
    if (!rejecting) return;
    if (!note.trim()) { setError('Write a short note so they know what to change.'); return; }
    setBusy(rejecting.item._id);
    setError('');
    try {
      if (rejecting.kind === 'course') {
        await convex.mutation(api.reviews.requestCourseChanges, { sessionToken: token, courseId: rejecting.item._id as Id<'courses'>, note });
        setToast(`Sent "${rejecting.item.title}" back to ${rejecting.item.instructorName} with your note.`);
      } else {
        await convex.mutation(api.reviews.declineJob, { sessionToken: token, jobId: rejecting.item._id as Id<'jobs'>, note });
        setToast(`Declined "${rejecting.item.title}". We sent your note to ${rejecting.item.employerName}.`);
      }
      setRejecting(null);
      setPreview(null);
    } catch (e) {
      setError(errorMessage(e, 'That decision was not saved. Try again.'));
    }
    setBusy(null);
  };

  const recipient = rejecting ? (rejecting.kind === 'course' ? rejecting.item.instructorName : rejecting.item.employerName) : '';

  return (
    <div className="ui-page">
      <PageHeader
        title="Reviews"
        description="New courses and job posts wait here until you approve them. Every decision is sent to the educator or employer in Chats."
      />

      {toast && (
        <Notice tone="success" className="mb-6" action={<button type="button" className="ui-link t-small" onClick={() => setToast('')}>Dismiss</button>}>
          {toast}
        </Notice>
      )}
      {error && !rejecting && <Notice tone="danger" className="mb-6">{error}</Notice>}

      <Tabs
        className="mb-6"
        label="Review queues"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'courses', label: 'Courses', count: queue ? courses.length : undefined },
          { value: 'jobs', label: 'Job posts', count: queue ? jobs.length : undefined },
        ]}
      />

      {queue === undefined ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
      ) : tab === 'courses' ? (
        courses.length === 0 ? (
          <EmptyState icon={CircleCheck} title="No courses waiting" description="New courses appear here when an educator sends one for review." />
        ) : (
          <div className="flex flex-col gap-3">
            {courses.map(c => (
              <Card key={c._id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <CourseThumb course={c} />
                  <div className="min-w-0 flex-1 basis-60">
                    <p style={{ fontWeight: 600, fontSize: 16 }}>{c.title}</p>
                    <p className="t-caption">by {c.instructorName}{c.submittedAt ? `, sent ${relativeTime(c.submittedAt)}` : ''}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge>{c.category}</Badge>
                      <Badge>{c.level}</Badge>
                      <Badge>{priceLabel(c.price)}</Badge>
                      <Badge>{plural(c.lessons.length, 'lesson')}</Badge>
                      {c.assignments.length > 0 && <Badge>{plural(c.assignments.length, 'assignment')}</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setPreview({ kind: 'course', item: c })}>Preview</Button>
                    <Button size="sm" variant="secondary" onClick={() => openReject({ kind: 'course', item: c })} disabled={busy === c._id}>Request changes</Button>
                    <Button size="sm" onClick={() => approve({ kind: 'course', item: c })} loading={busy === c._id}>Approve</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : jobs.length === 0 ? (
        <EmptyState icon={CircleCheck} title="No job posts waiting" description="New job posts appear here when an employer posts a role." />
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map(j => (
            <Card key={j._id} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start gap-4">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
                  <Briefcase size={20} aria-hidden />
                </span>
                <div className="min-w-0 flex-1 basis-60">
                  <p style={{ fontWeight: 600, fontSize: 16 }}>{j.title}</p>
                  <p className="t-caption">{j.company}, posted by {j.employerName} {relativeTime(j._creationTime)}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 t-caption">
                    <span className="inline-flex items-center gap-1.5"><MapPin size={13} aria-hidden />{j.location}, {TYPE_LABEL[j.type] ?? j.type}</span>
                    {j.salaryRange && <span className="inline-flex items-center gap-1.5"><Wallet size={13} aria-hidden />{j.salaryRange}</span>}
                  </div>
                  <p className="mt-2 t-small t-secondary line-clamp-2">{j.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPreview({ kind: 'job', item: j })}>Preview</Button>
                  <Button size="sm" variant="secondary" onClick={() => openReject({ kind: 'job', item: j })} disabled={busy === j._id}>Decline</Button>
                  <Button size="sm" onClick={() => approve({ kind: 'job', item: j })} loading={busy === j._id}>Approve</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview?.item.title ?? ''}
        description={preview?.kind === 'course'
          ? `${preview.item.category}, ${preview.item.level}, ${priceLabel(preview.item.price)}. By ${preview.item.instructorName}.`
          : preview ? `${preview.item.company}, ${preview.item.location} (${TYPE_LABEL[preview.item.type] ?? preview.item.type}). Posted by ${preview.item.employerName}.` : undefined}
        maxWidth={680}
        footer={preview ? (
          <>
            <Button variant="ghost" onClick={() => setPreview(null)}>Close</Button>
            <Button variant="secondary" onClick={() => openReject(preview)}>{preview.kind === 'course' ? 'Request changes' : 'Decline'}</Button>
            <Button onClick={() => approve(preview)} loading={busy === preview.item._id}>Approve</Button>
          </>
        ) : undefined}
      >
        {preview?.kind === 'course' && (
          <div className="flex flex-col gap-6">
            <p className="t-secondary" style={{ whiteSpace: 'pre-line' }}>{preview.item.description}</p>
            <section aria-labelledby="preview-lessons">
              <h3 id="preview-lessons" className="mb-2 t-small" style={{ fontWeight: 600 }}>{plural(preview.item.lessons.length, 'lesson')}</h3>
              <ol className="overflow-hidden" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                {preview.item.lessons.map((l, i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-2.5 t-small" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <span className="num w-5 shrink-0 t-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{l.title}</span>
                    {l.hasVideo && <span className="inline-flex items-center gap-1 t-caption"><PlayCircle size={13} aria-hidden /> Video</span>}
                    {l.hasNotes && <span className="inline-flex items-center gap-1 t-caption"><FileText size={13} aria-hidden /> Notes</span>}
                    {!l.hasVideo && !l.hasNotes && <Badge tone="warning">Empty</Badge>}
                    {l.durationMinutes ? <span className="num t-caption">{l.durationMinutes} min</span> : null}
                  </li>
                ))}
              </ol>
            </section>
            {preview.item.assignments.length > 0 && (
              <section aria-labelledby="preview-assignments">
                <h3 id="preview-assignments" className="mb-2 t-small" style={{ fontWeight: 600 }}>Assignments</h3>
                <ul className="flex flex-col gap-1.5">
                  {preview.item.assignments.map((a, i) => (
                    <li key={i} className="flex items-center gap-2 t-small t-secondary"><ClipboardList size={14} aria-hidden /> {a.title} <span className="t-caption">(out of {a.maxGrade})</span></li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        {preview?.kind === 'job' && (
          <div className="flex flex-col gap-5">
            {preview.item.salaryRange && <p className="t-small"><span className="t-muted">Pay: </span>{preview.item.salaryRange}</p>}
            {preview.item.deadline && <p className="t-small"><span className="t-muted">Apply by: </span>{formatDate(preview.item.deadline)}</p>}
            <p className="t-secondary" style={{ whiteSpace: 'pre-line' }}>{preview.item.description}</p>
            {preview.item.skills.length > 0 && <div className="flex flex-wrap gap-1.5">{preview.item.skills.map(s => <Badge key={s}>{s}</Badge>)}</div>}
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={rejecting?.kind === 'course' ? 'Request changes' : 'Decline job post'}
        description={rejecting ? `We send your note to ${recipient} in Chats.${rejecting.kind === 'course' ? ' They can edit the course and send it again.' : ''}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)} disabled={!!busy}>Cancel</Button>
            <Button variant={rejecting?.kind === 'job' ? 'danger' : 'primary'} onClick={sendNote} loading={!!busy}>
              {rejecting?.kind === 'course' ? 'Send back with note' : 'Decline and send note'}
            </Button>
          </>
        }
      >
        <Field label={rejecting?.kind === 'course' ? 'What needs to change' : 'Why it was declined'} htmlFor="review-note" error={error || null}>
          <Textarea
            id="review-note"
            rows={4}
            value={note}
            onChange={e => setNote(e.target.value)}
            maxLength={1000}
            placeholder={rejecting?.kind === 'course' ? 'Lesson 3 has no video or notes yet.' : 'Add the salary range and where the role is based.'}
          />
        </Field>
      </Dialog>
    </div>
  );
};

export default Reviews;
