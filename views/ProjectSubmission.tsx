import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { api } from '../services/backend';
import { getSession } from '../services/session';
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Skeleton } from '../components/ds';
import type { Tone } from '../components/ds';
import { formatDate } from '../lib/format';

interface ProjectRow {
  courseId: string;
  courseTitle: string;
  title: string;
  dueDate: string | null;
  status: 'todo' | 'submitted' | 'graded' | 'returned';
  grade: number | null;
}

const STATUS: Record<ProjectRow['status'], { label: string; tone: Tone }> = {
  todo: { label: 'Not submitted', tone: 'warning' },
  submitted: { label: 'Waiting for a grade', tone: 'info' },
  graded: { label: 'Graded', tone: 'success' },
  returned: { label: 'Returned for changes', tone: 'danger' },
};

const ProjectSubmission: React.FC = () => {
  const session = getSession();
  const [rows, setRows] = useState<ProjectRow[] | null>(null);

  useEffect(() => {
    if (!session) { setRows([]); return; }
    let alive = true;
    (async () => {
      const enrollments = await api.getEnrollments(session.userId);
      const found = await Promise.all(enrollments.map(async e => {
        const assignment = await api.getAssignment(e.courseId).catch(() => null);
        if (!assignment) return null;
        const submission = await api.getMySubmission(assignment.id, session.userId).catch(() => null);
        const status: ProjectRow['status'] = !submission ? 'todo'
          : submission.status === 'RETURNED' ? 'returned'
          : submission.grade !== null ? 'graded' : 'submitted';
        return {
          courseId: e.courseId,
          courseTitle: e.course?.title ?? 'Course',
          title: assignment.title,
          dueDate: assignment.dueDate,
          status,
          grade: submission?.grade ?? null,
        } satisfies ProjectRow;
      }));
      if (alive) setRows(found.filter((r): r is ProjectRow => r !== null));
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ui-page">
      <PageHeader title="Projects" description="Each course ends with a project. Submit it from the course page and your educator grades it with written feedback." />

      {rows === null ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20" style={{ borderRadius: 'var(--radius-lg)' }} />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No projects yet"
          description="Projects appear here for courses you are enrolled on, once the educator has set one."
          action={<ButtonLink to="/courses" variant="secondary">Browse courses</ButtonLink>}
        />
      ) : (
        <Card>
          <ul>
            {rows.map((row, i) => (
              <li key={row.courseId} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="truncate" style={{ fontWeight: 600 }}>{row.title}</p>
                  <p className="t-caption">
                    <Link to={`/courses/${row.courseId}`} className="ui-link" style={{ color: 'var(--color-text-muted)' }}>{row.courseTitle}</Link>
                    {row.dueDate ? `, due ${formatDate(row.dueDate)}` : ''}
                  </p>
                </div>
                <Badge tone={STATUS[row.status].tone}>
                  {row.status === 'graded' && row.grade !== null ? `Graded ${row.grade}/100` : STATUS[row.status].label}
                </Badge>
                <ButtonLink to={`/courses/${row.courseId}`} size="sm" variant={row.status === 'todo' || row.status === 'returned' ? 'primary' : 'secondary'}>
                  {row.status === 'todo' ? 'Submit project' : row.status === 'returned' ? 'Resubmit' : 'View'}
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
