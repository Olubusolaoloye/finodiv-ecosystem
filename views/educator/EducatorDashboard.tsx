import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Plus } from 'lucide-react';
import { getSession } from '../../services/session';
import { convex } from '../../services/convex';
import { api as convexApi } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, PageHeader, Skeleton, Stat } from '../../components/ds';
import { formatNaira, usdToNaira } from '../../lib/format';

interface Row { id: string; title: string; category: string; price: number; enrolled: number; published: boolean; pending: number }

const EducatorDashboard: React.FC = () => {
  const session = getSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) { setRows([]); return; }
    const courses = await convex.query(convexApi.courses.listByInstructor, { instructorId: session.userId }).catch(() => []);
    const withPending = await Promise.all(courses.map(async c => {
      const pending = await convex.query(convexApi.submissions.listPendingByCourse, { courseId: c._id }).catch(() => []);
      return { id: c._id as string, title: c.title, category: c.category, price: c.price, enrolled: c.enrolledCount, published: c.isPublished, pending: pending.length };
    }));
    setRows(withPending.sort((a, b) => b.pending - a.pending || Number(b.published) - Number(a.published)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  const publish = async (id: string) => {
    if (!session) return;
    setPublishing(id);
    setError('');
    try {
      await convex.mutation(convexApi.courses.publish, { id: id as Id<'courses'>, instructorId: session.userId });
      await load();
    } catch {
      setError('The course could not be published. Try again.');
    }
    setPublishing(null);
  };

  const learners = (rows ?? []).reduce((s, r) => s + r.enrolled, 0);
  const pending = (rows ?? []).reduce((s, r) => s + r.pending, 0);

  return (
    <div className="ui-page">
      <PageHeader
        title="Teaching"
        description="Your courses, learners and the projects waiting for a grade."
        actions={<ButtonLink to="/educator/upload" icon={Plus}>New course</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Courses" value={rows === null ? '–' : rows.length} hint={rows ? `${rows.filter(r => r.published).length} published` : undefined} />
        <Stat label="Learners enrolled" value={rows === null ? '–' : learners} />
        <Stat label="Projects to grade" value={rows === null ? '–' : pending} className="col-span-2 lg:col-span-1" />
      </div>

      {error && <Notice tone="danger" className="mt-6">{error}</Notice>}

      <section className="mt-10" aria-labelledby="my-courses">
        <h2 id="my-courses" className="mb-4" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Your courses</h2>
        {rows === null ? (
          <div className="flex flex-col gap-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={BookOpen} title="You have not created a course yet" description="Add lessons and a project, then publish it to the catalog." action={<ButtonLink to="/educator/upload" icon={Plus}>Create your first course</ButtonLink>} />
        ) : (
          <Card>
            <ul>
              {rows.map((row, i) => (
                <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="truncate" style={{ fontWeight: 600 }}>{row.title}</p>
                    <p className="t-caption">{row.category}, {row.price > 0 ? formatNaira(usdToNaira(row.price)) : 'Free'}, {row.enrolled} enrolled</p>
                  </div>
                  {row.published ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}
                  {row.pending > 0 && <Badge tone="accent">{row.pending} to grade</Badge>}
                  <div className="flex gap-2">
                    {!row.published && <Button size="sm" variant="secondary" loading={publishing === row.id} onClick={() => publish(row.id)}>Publish</Button>}
                    {row.published && <Link to={`/courses/${row.id}`} className="ui-btn ui-btn--ghost ui-btn--sm">View</Link>}
                    <ButtonLink size="sm" to={`/educator/submissions/${row.id}`} variant={row.pending ? 'primary' : 'secondary'}>Submissions</ButtonLink>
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
