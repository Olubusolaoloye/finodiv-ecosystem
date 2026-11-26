import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ClipboardList, ExternalLink } from 'lucide-react';
import { convex } from '../../services/convex';
import { api as convexApi } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, Input, Notice, PageHeader, Skeleton, Tabs, Textarea } from '../../components/ds';
import type { Tone } from '../../components/ds';
import { formatDate } from '../../lib/format';

interface Sub {
  id: string;
  userId: string;
  name: string;
  email: string;
  content: string;
  fileUrl?: string;
  submittedAt: number;
  grade?: number;
  feedback?: string;
  status: 'SUBMITTED' | 'GRADED' | 'RETURNED';
}

type Filter = 'todo' | 'graded' | 'all';

const STATUS: Record<Sub['status'], { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'To grade', tone: 'warning' },
  GRADED: { label: 'Graded', tone: 'success' },
  RETURNED: { label: 'Returned', tone: 'neutral' },
};

const ViewSubmissions: React.FC = () => {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [filter, setFilter] = useState<Filter>('todo');
  const [selected, setSelected] = useState<Sub | null>(null);
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState<'grade' | 'return' | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const id = courseId as Id<'courses'>;
    const [course, assignments, rows] = await Promise.all([
      convex.query(convexApi.courses.getById, { id }).catch(() => null),
      convex.query(convexApi.submissions.listAssignmentsByCourse, { courseId: id }).catch(() => []),
      convex.query(convexApi.submissions.listByCourse, { courseId: id }).catch(() => []),
    ]);
    setCourseTitle(course?.title ?? 'Course');
    setProjectTitle(assignments[0]?.title ?? '');
    const people = new Map<string, { name: string; email: string }>();
    await Promise.all([...new Set(rows.map(r => r.userId))].map(async uid => {
      const p = await convex.query(convexApi.profiles.getByUserId, { userId: uid }).catch(() => null);
      people.set(uid, { name: p?.name ?? 'Learner', email: p?.email ?? '' });
    }));
    setSubs(rows.map(r => ({
      id: r._id as string,
      userId: r.userId,
      name: people.get(r.userId)?.name ?? 'Learner',
      email: people.get(r.userId)?.email ?? '',
      content: r.content,
      fileUrl: r.fileUrl,
      submittedAt: r._creationTime,
      grade: r.grade,
      feedback: r.feedback,
      status: r.status,
    })).sort((a, b) => b.submittedAt - a.submittedAt));
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (subs ?? []).filter(s =>
    filter === 'all' || (filter === 'todo' ? s.status === 'SUBMITTED' : s.status === 'GRADED'),
  ), [subs, filter]);

  const open = (s: Sub) => { setSelected(s); setGrade(s.grade !== undefined ? String(s.grade) : ''); setFeedback(s.feedback ?? ''); setError(''); };

  const saveGrade = async () => {
    if (!selected) return;
    const value = Number(grade);
    if (grade === '' || Number.isNaN(value) || value < 0 || value > 100) { setError('Enter a grade from 0 to 100.'); return; }
    setSaving('grade');
    try {
      await convex.mutation(convexApi.submissions.grade, { submissionId: selected.id as Id<'submissions'>, grade: value, feedback: feedback.trim() || undefined });
      setSelected(null);
      await load();
    } catch {
      setError('The grade was not saved. Try again.');
    }
    setSaving(null);
  };

  const returnSubmission = async () => {
    if (!selected) return;
    setSaving('return');
    try {
      await convex.mutation(convexApi.submissions.returnToStudent, { submissionId: selected.id as Id<'submissions'> });
      setSelected(null);
      await load();
    } catch {
      setError('The submission was not returned. Try again.');
    }
    setSaving(null);
  };

  const counts = {
    todo: (subs ?? []).filter(s => s.status === 'SUBMITTED').length,
    graded: (subs ?? []).filter(s => s.status === 'GRADED').length,
    all: (subs ?? []).length,
  };

  return (
    <div className="ui-page">
      <PageHeader
        title="Submissions"
        description={projectTitle ? `${courseTitle}: ${projectTitle}` : courseTitle}
        back={{ to: '/educator', label: 'Teaching' }}
      />

      <Tabs
        label="Filter submissions"
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'todo', label: 'To grade', count: counts.todo },
          { value: 'graded', label: 'Graded', count: counts.graded },
          { value: 'all', label: 'All', count: counts.all },
        ]}
      />

      <div className="mt-6">
        {subs === null ? (
          <div className="flex flex-col gap-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={filter === 'todo' ? 'Nothing to grade' : 'No submissions here'}
            description={subs.length ? 'Switch tabs to see other submissions.' : projectTitle ? 'Submissions appear here when learners send their project.' : 'This course has no project yet, so learners have nothing to submit.'}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {shown.map(s => (
              <Card key={s.id} className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <Avatar name={s.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p style={{ fontWeight: 600 }}>{s.name}</p>
                      <Badge tone={STATUS[s.status].tone}>{s.status === 'GRADED' && s.grade !== undefined ? `Graded ${s.grade}/100` : STATUS[s.status].label}</Badge>
                    </div>
                    <p className="t-caption">{s.email ? `${s.email}, ` : ''}submitted {formatDate(s.submittedAt)}</p>
                    <p className="mt-3 t-small t-secondary line-clamp-3" style={{ whiteSpace: 'pre-line' }}>{s.content}</p>
                    {s.fileUrl && (
                      <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="ui-link mt-2 inline-flex items-center gap-1 t-small">
                        Open attachment <ExternalLink size={13} aria-hidden />
                      </a>
                    )}
                  </div>
                  <Button size="sm" variant={s.status === 'SUBMITTED' ? 'primary' : 'secondary'} onClick={() => open(s)}>
                    {s.status === 'SUBMITTED' ? 'Grade' : 'Review'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Grade ${selected.name}` : 'Grade'}
        description={projectTitle || undefined}
        maxWidth={600}
        footer={
          <>
            <Button variant="ghost" onClick={returnSubmission} loading={saving === 'return'} disabled={!!saving}>Return for changes</Button>
            <Button onClick={saveGrade} loading={saving === 'grade'} disabled={!!saving}>Save grade</Button>
          </>
        }
      >
        {selected && (
          <div className="flex flex-col gap-5">
            <div className="custom-scrollbar max-h-56 overflow-y-auto p-4 t-small t-secondary" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-deep)', whiteSpace: 'pre-line' }}>
              {selected.content}
            </div>
            <Field label="Grade out of 100" htmlFor="grade" error={error && /grade from/.test(error) ? error : null}>
              <Input id="grade" type="number" inputMode="numeric" min={0} max={100} value={grade} onChange={e => setGrade(e.target.value)} className="sm:max-w-[10rem]" />
            </Field>
            <Field label="Feedback" htmlFor="feedback" optional hint="What worked, and one thing to improve.">
              <Textarea id="feedback" rows={4} value={feedback} onChange={e => setFeedback(e.target.value)} />
            </Field>
            {error && !/grade from/.test(error) && <Notice tone="danger">{error}</Notice>}
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default ViewSubmissions;
