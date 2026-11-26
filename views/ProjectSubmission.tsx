import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { api } from '../services/backend';
import { convex } from '../services/convex';
import { getSession } from '../services/session';
import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Skeleton } from '../components/ds';
import type { Tone } from '../components/ds';
import { formatDate } from '../lib/format';

interface ProjectRow {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  dueDate?: number;
  maxGrade: number;
  status: 'todo' | 'submitted' | 'graded' | 'returned';
  grade?: number;
}

const STATUS: Record<ProjectRow['status'], { label: string; tone: Tone }> = {
  todo: { label: 'Not submitted', tone: 'warning' },
  submitted: { label: 'Waiting for a grade', tone: 'info' },
  graded: { label: 'Graded', tone: 'success' },
  returned: { label: 'Returned for changes', tone: 'danger' },
};

const ORDER: Record<ProjectRow['status'], number> = { returned: 0, todo: 1, submitted: 2, graded: 3 };

const isConvexId = (id: string) => /^[a-z0-9]{20,}$/.test(id);

const ProjectSubmission: React.FC = () => {
  const session = getSession();
  const [rows, setRows] = useState<ProjectRow[] | null>(null);

  useEffect(() => {
    if (!session) { setRows([]); return; }
    let alive = true;
    (async () => {
      const [enrollments, mine] = await Promise.all([
        api.getEnrollments(session.userId),
        convex.query(convexApi.submissions.listByUser, { sessionToken: session.token }).catch(() => []),
      ]);
      const perCourse = await Promise.all(enrollments.filter(e => isConvexId(e.courseId)).map(async e => {
        const assignments = await convex.query(convexApi.submissions.listAssignmentsByCourse, { courseId: e.courseId as Id<'courses'> }).catch(() => []);
        return assignments.map((a): ProjectRow => {
          const sub = mine.find(s => s.assignmentId === a._id);
          return {
            id: a._id,
            courseId: e.courseId,
            courseTitle: e.course?.title ?? 'Course',
            title: a.title,
            dueDate: a.dueDate,
            maxGrade: a.maxGrade,
            status: !sub ? 'todo' : sub.status === 'RETURNED' ? 'returned' : sub.status === 'GRADED' ? 'graded' : 'submitted',
            grade: sub?.grade,
          };
        });
      }));
      const flat = perCourse.flat().sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.dueDate ?? Infinity) - (b.dueDate ?? Infinity));
      if (alive) setRows(flat);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ui-page">
      <PageHeader title="Projects" description="Hand in each assignment from its course page. Your educator grades it with written feedback." />

      {rows === null ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20" style={{ borderRadius: 'var(--radius-lg)' }} />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No projects yet"
          description="Assignments appear here for courses you are enrolled on, once the educator sets them."
          action={<ButtonLink to="/courses" variant="secondary">Browse courses</ButtonLink>}
        />
      ) : (
        <Card>
          <ul>
            {rows.map((row, i) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="truncate" style={{ fontWeight: 600 }}>{row.title}</p>
                  <p className="t-caption">
                    <Link to={`/courses/${row.courseId}`} className="ui-link" style={{ color: 'var(--color-text-muted)' }}>{row.courseTitle}</Link>
                    {row.dueDate ? `, due ${formatDate(row.dueDate)}` : ''}
                  </p>
                </div>
                <Badge tone={STATUS[row.status].tone}>
                  {row.status === 'graded' && row.grade !== undefined ? `Graded ${row.grade}/${row.maxGrade}` : STATUS[row.status].label}
                </Badge>
                <ButtonLink to={`/courses/${row.courseId}`} size="sm" variant={row.status === 'todo' || row.status === 'returned' ? 'primary' : 'secondary'}>
                  {row.status === 'todo' ? 'Submit work' : row.status === 'returned' ? 'Resubmit' : 'View'}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};

export default ProjectSubmission;
