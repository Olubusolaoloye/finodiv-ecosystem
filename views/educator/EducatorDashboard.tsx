import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { BookOpen, ClipboardList, Pencil, Plus } from 'lucide-react';
import { UserRole } from '../../types';
import { getSession } from '../../services/session';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, PageHeader, Skeleton, Stat } from '../../components/ds';
import type { Tone } from '../../components/ds';
import { plural } from '../../lib/format';

type Status = 'live' | 'review' | 'changes' | 'draft';

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  live: { label: 'Published', tone: 'success' },
  review: { label: 'In review', tone: 'info' },
  changes: { label: 'Changes requested', tone: 'warning' },
  draft: { label: 'Draft', tone: 'neutral' },
};

const EducatorDashboard: React.FC<{ submissionsView?: boolean; role?: UserRole }> = ({ submissionsView, role }) => {
  const session = getSession();
  const isAdmin = role === UserRole.ADMIN;
  const data = useQuery(api.submissions.instructorCourses, session ? { sessionToken: session.token } : 'skip');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loading = data === undefined && !!session;
  const statusOf = (c: { isPublished: boolean; review?: string }): Status =>
    c.isPublished ? 'live' : c.review === 'pending' ? 'review' : c.review === 'changes_requested' ? 'changes' : 'draft';
  const order: Record<Status, number> = { changes: 0, draft: 1, review: 2, live: 3 };
  const courses = [...(data ?? [])].sort(
    (a, b) => b.pendingCount - a.pendingCount || order[statusOf(a)] - order[statusOf(b)],
  );
  const learners = courses.reduce((s, c) => s + (c.enrolledCount || 0), 0);
  const pending = courses.reduce((s, c) => s + c.pendingCount, 0);
  const inReview = courses.filter(c => statusOf(c) === 'review').length;
  const rated = courses.filter(c => c.rating);
  const avgRating = rated.length ? Math.round((rated.reduce((s, c) => s + (c.rating ?? 0), 0) / rated.length) * 10) / 10 : null;

  const run = async (id: Id<'courses'>, action: 'submit' | 'withdraw') => {
    if (!session) return;
    setBusy(id);
    setError('');
    try {
      if (action === 'submit') await convex.mutation(api.courses.submitForReview, { sessionToken: session.token, id });
      else await convex.mutation(api.courses.withdrawFromReview, { sessionToken: session.token, id });
    } catch (e) {
      setError(errorMessage(e, action === 'submit' ? 'The course was not sent for review. Try again.' : 'The course was not withdrawn. Try again.'));
    }
    setBusy(null);
  };

  const dash = (v: number | string) => (loading ? '–' : v);

  return (
    <div className="ui-page">
      <PageHeader
        title={submissionsView ? 'Grading' : 'Teaching'}
        description={submissionsView
          ? 'Pick a course to set its assignments and grade each learner.'
          : isAdmin
            ? 'Your courses, learners and the projects waiting for a grade.'
            : 'Your courses, learners and the projects waiting for a grade. Every new course is checked by an admin before it goes live.'}
        actions={<ButtonLink to="/educator/upload" icon={Plus}>New course</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Courses" value={dash(courses.length)} hint={loading ? undefined : `${courses.filter(c => c.isPublished).length} published${inReview ? `, ${inReview} in review` : ''}`} />
        <Stat label="Learners enrolled" value={dash(learners)} />
        <Stat label="Projects to grade" value={dash(pending)} />
        <Stat label="Average rating" value={dash(avgRating ?? '–')} hint={!loading && !avgRating ? 'No ratings yet' : undefined} />
      </div>

      {error && <Notice tone="danger" className="mt-6">{error}</Notice>}

      <section className="mt-10" aria-labelledby="my-courses">
        <h2 id="my-courses" className="mb-4" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>
          {submissionsView ? 'Choose a course' : 'Your courses'}
        </h2>
        {loading ? (
          <div className="flex flex-col gap-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
        ) : courses.length === 0 ? (
          <EmptyState
            icon={submissionsView ? ClipboardList : BookOpen}
            title="You have not created a course yet"
            description="Add lessons and a project, then send it for review. Submissions show up here once learners hand in work."
            action={<ButtonLink to="/educator/upload" icon={Plus}>Create your first course</ButtonLink>}
          />
        ) : (
          <Card>
            <ul>
              {courses.map((c, i) => {
                const status = statusOf(c);
                const editable = status === 'draft' || status === 'changes';
                return (
                  <li key={c._id} className="px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="truncate" style={{ fontWeight: 600 }}>{c.title}</p>
                        <p className="t-caption">
                          {c.category}, {plural(c.lessonCount, 'lesson')}, {plural(c.enrolledCount || 0, 'learner')}, {plural(c.assignmentCount, 'assignment')}
                          {c.rating ? `, rated ${c.rating}` : ''}
                        </p>
                      </div>
                      <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>
                      {c.pendingCount > 0 && <Badge tone="accent">{c.pendingCount} to grade</Badge>}
                      <div className="flex flex-wrap gap-2">
                        {!submissionsView && editable && (
                          <>
                            <ButtonLink size="sm" variant="ghost" icon={Pencil} to={`/educator/upload?edit=${c._id}`}>Edit</ButtonLink>
                            <Button size="sm" variant="secondary" loading={busy === c._id} onClick={() => run(c._id, 'submit')}>
                              {isAdmin ? 'Publish' : 'Send for review'}
                            </Button>
                          </>
                        )}
                        {!submissionsView && status === 'review' && (
                          <Button size="sm" variant="ghost" loading={busy === c._id} onClick={() => run(c._id, 'withdraw')}>Withdraw</Button>
                        )}
                        {!submissionsView && status === 'live' && <Link to={`/courses/${c._id}`} className="ui-btn ui-btn--ghost ui-btn--sm">View</Link>}
                        <ButtonLink size="sm" to={`/educator/submissions/${c._id}`} variant={c.pendingCount || submissionsView ? 'primary' : 'secondary'}>
                          {c.assignmentCount ? 'Grade work' : 'Add assignments'}
                        </ButtonLink>
                      </div>
                    </div>
                    {status === 'changes' && c.reviewNote && !submissionsView && (
                      <p className="mt-3 p-3 t-small" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-warning-soft)', color: 'var(--color-text-primary)', whiteSpace: 'pre-line' }}>
                        <span style={{ fontWeight: 600 }}>What to change: </span>{c.reviewNote}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
};

export default EducatorDashboard;
