import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { BookOpen, ClipboardList, Plus } from 'lucide-react';
import { getSession } from '../../services/session';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, PageHeader, Skeleton, Stat } from '../../components/ds';
import { plural } from '../../lib/format';

const EducatorDashboard: React.FC<{ submissionsView?: boolean }> = ({ submissionsView }) => {
  const session = getSession();
  const data = useQuery(api.submissions.instructorCourses, session ? { instructorId: session.userId } : 'skip');
  const [publishing, setPublishing] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loading = data === undefined && !!session;
  const courses = [...(data ?? [])].sort(
    (a, b) => b.pendingCount - a.pendingCount || Number(b.isPublished) - Number(a.isPublished),
  );
  const learners = courses.reduce((s, c) => s + (c.enrolledCount || 0), 0);
  const pending = courses.reduce((s, c) => s + c.pendingCount, 0);
  const rated = courses.filter(c => c.rating);
  const avgRating = rated.length ? Math.round((rated.reduce((s, c) => s + (c.rating ?? 0), 0) / rated.length) * 10) / 10 : null;

  const publish = async (id: Id<'courses'>) => {
    if (!session) return;
    setPublishing(id);
    setError('');
    try {
      await convex.mutation(api.courses.publish, { id, instructorId: session.userId });
    } catch (e) {
      setError(errorMessage(e, 'The course could not be published. Try again.'));
    }
    setPublishing(null);
  };

  const dash = (v: number | string) => (loading ? '–' : v);

  return (
    <div className="ui-page">
      <PageHeader
        title={submissionsView ? 'Grading' : 'Teaching'}
        description={submissionsView
          ? 'Pick a course to set its assignments and grade each learner.'
          : 'Your courses, learners and the projects waiting for a grade.'}
        actions={<ButtonLink to="/educator/upload" icon={Plus}>New course</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Courses" value={dash(courses.length)} hint={loading ? undefined : `${courses.filter(c => c.isPublished).length} published`} />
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
            description="Add lessons and a project, then publish it to the catalog. Submissions show up here once learners hand in work."
            action={<ButtonLink to="/educator/upload" icon={Plus}>Create your first course</ButtonLink>}
          />
        ) : (
          <Card>
            <ul>
              {courses.map((c, i) => (
                <li key={c._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="truncate" style={{ fontWeight: 600 }}>{c.title}</p>
                    <p className="t-caption">
                      {c.category}, {plural(c.enrolledCount || 0, 'learner')}, {plural(c.assignmentCount, 'assignment')}
                      {c.rating ? `, rated ${c.rating}` : ''}
                    </p>
                  </div>
                  {c.isPublished ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}
                  {c.pendingCount > 0 && <Badge tone="accent">{c.pendingCount} to grade</Badge>}
                  <div className="flex gap-2">
                    {!c.isPublished && !submissionsView && (
                      <Button size="sm" variant="secondary" loading={publishing === c._id} onClick={() => publish(c._id)}>Publish</Button>
                    )}
                    {c.isPublished && !submissionsView && <Link to={`/courses/${c._id}`} className="ui-btn ui-btn--ghost ui-btn--sm">View</Link>}
                    <ButtonLink size="sm" to={`/educator/submissions/${c._id}`} variant={c.pendingCount || submissionsView ? 'primary' : 'secondary'}>
                      {c.assignmentCount ? 'Grade work' : 'Add assignments'}
                    </ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
};

export default EducatorDashboard;
