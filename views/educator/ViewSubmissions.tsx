import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { CalendarClock, ClipboardList, ExternalLink, FileText, MessagesSquare, Plus, Users } from 'lucide-react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { convex } from '../../services/convex';
import { getSession } from '../../services/session';
import { errorMessage } from '../../services/errors';
import {
  Avatar, Badge, Button, ButtonLink, Card, Dialog, EmptyState, Field, Input, Notice, PageHeader, PageLoader, Segmented, Textarea,
} from '../../components/ds';
import type { Tone } from '../../components/ds';
import { formatDate, plural } from '../../lib/format';

type Status = 'SUBMITTED' | 'GRADED' | 'RETURNED';

interface Submission {
  _id: Id<'submissions'>;
  _creationTime: number;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentAvatar?: string;
  content: string;
  fileUrl?: string;
  grade?: number;
  feedback?: string;
  status: Status;
}

interface GradeTarget { submission: Submission; assignmentTitle: string; maxGrade: number }

const isWebLink = (url?: string) => !!url && /^https?:\/\//i.test(url);

const StatusBadge: React.FC<{ status?: Status; grade?: number; max: number }> = ({ status, grade, max }) => {
  const look: { label: string; tone: Tone } =
    !status ? { label: 'Missing', tone: 'neutral' } :
    status === 'GRADED' ? { label: grade !== undefined ? `${grade}/${max}` : 'Graded', tone: 'success' } :
    status === 'RETURNED' ? { label: 'Returned', tone: 'info' } :
    { label: 'To grade', tone: 'warning' };
  return <Badge tone={look.tone}>{look.label}</Badge>;
};

const rowClass = 'flex w-full items-center gap-3 px-4 py-3 text-left';
const rowStyle = (filled: boolean): React.CSSProperties => ({
  borderRadius: 'var(--radius-md)',
  border: filled ? '1px solid var(--color-border)' : '1px dashed var(--color-border-strong)',
  background: filled ? 'var(--color-bg-deep)' : 'transparent',
});

const ViewSubmissions: React.FC = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const session = getSession();
  const gradebook = useQuery(
    api.submissions.courseGradebook,
    courseId && session ? { sessionToken: session.token, courseId: courseId as Id<'courses'> } : 'skip',
  );

  const [view, setView] = useState<'assignment' | 'student'>('assignment');

  const [target, setTarget] = useState<GradeTarget | null>(null);
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState<'grade' | 'return' | null>(null);
  const [gradeError, setGradeError] = useState('');

  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDue, setNewDue] = useState('');
  const [newMax, setNewMax] = useState('100');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const byStudent = useMemo(() => {
    if (!gradebook) return [];
    return gradebook.students.map(student => ({
      ...student,
      rows: gradebook.assignments.map(a => ({
        assignment: a,
        submission: a.submissions.find(s => s.userId === student.userId),
      })),
    }));
  }, [gradebook]);

  const openGrade = (t: GradeTarget) => {
    setTarget(t);
    setGrade(t.submission.grade !== undefined ? String(t.submission.grade) : '');
    setFeedback(t.submission.feedback ?? '');
    setGradeError('');
  };

  const saveGrade = async () => {
    if (!target || !session) return;
    const value = Number(grade);
    if (grade.trim() === '' || !Number.isFinite(value) || value < 0 || value > target.maxGrade) {
      setGradeError(`Enter a grade from 0 to ${target.maxGrade}.`);
      return;
    }
    setSaving('grade');
    try {
      await convex.mutation(api.submissions.grade, {
        sessionToken: session.token,
        submissionId: target.submission._id,
        grade: value,
        feedback: feedback.trim() || undefined,
      });
      setTarget(null);
    } catch (e) {
      setGradeError(errorMessage(e, 'The grade was not saved. Try again.'));
    }
    setSaving(null);
  };

  const returnForChanges = async () => {
    if (!target || !session) return;
    setSaving('return');
    try {
      await convex.mutation(api.submissions.returnToStudent, { sessionToken: session.token, submissionId: target.submission._id });
      setTarget(null);
    } catch (e) {
      setGradeError(errorMessage(e, 'The submission was not returned. Try again.'));
    }
    setSaving(null);
  };

  const closeNew = () => { setShowNew(false); setCreateError(''); };

  const createAssignment = async () => {
    if (!session || !courseId) return;
    setCreateError('');
    if (!newTitle.trim()) { setCreateError('Give the assignment a title.'); return; }
    const max = Number(newMax);
    if (!Number.isFinite(max) || max < 1 || max > 1000) { setCreateError('Max grade must be between 1 and 1000.'); return; }
    setCreating(true);
    try {
      await convex.mutation(api.submissions.createAssignment, {
        sessionToken: session.token,
        courseId: courseId as Id<'courses'>,
        title: newTitle.trim(),
        description: newDesc.trim(),
        dueDate: newDue ? new Date(newDue).getTime() : undefined,
        maxGrade: max,
      });
      setNewTitle(''); setNewDesc(''); setNewDue(''); setNewMax('100');
      closeNew();
    } catch (e) {
      setCreateError(errorMessage(e, 'The assignment was not created. Try again.'));
    }
    setCreating(false);
  };

  if (gradebook === undefined && session) return <PageLoader label="Loading gradebook" />;

  if (!gradebook) {
    return (
      <div className="ui-page">
        <EmptyState
          icon={ClipboardList}
          title="You cannot grade this course"
          description="Only the course instructor or an admin can see its submissions."
          action={<ButtonLink to="/educator/submissions" variant="secondary">Back to grading</ButtonLink>}
        />
      </div>
    );
  }

  const totalPending = gradebook.assignments.reduce((n, a) => n + a.submissions.filter(s => s.status === 'SUBMITTED').length, 0);
  const studentCount = gradebook.students.length;

  return (
    <div className="ui-page">
      <PageHeader
        title={gradebook.courseTitle}
        description={`${plural(gradebook.assignments.length, 'assignment')}, ${plural(studentCount, 'learner')}, ${totalPending} to grade`}
        back={{ to: '/educator/submissions', label: 'Grading' }}
        actions={<Button icon={Plus} onClick={() => setShowNew(true)}>New assignment</Button>}
      />

      {gradebook.assignments.length > 0 && (
        <Segmented
          label="Group submissions"
          value={view}
          onChange={setView}
          options={[
            { value: 'assignment', label: 'By assignment', icon: FileText },
            { value: 'student', label: 'By learner', icon: Users },
          ]}
        />
      )}

      <div className="mt-6">
        {gradebook.assignments.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No assignments yet"
            description="Create an assignment and enrolled learners can hand in work from the course page."
            action={<Button icon={Plus} onClick={() => setShowNew(true)}>New assignment</Button>}
          />
        ) : view === 'assignment' ? (
          <div className="flex flex-col gap-4">
            {gradebook.assignments.map(a => {
              const submitted = new Set(a.submissions.map(s => s.userId));
              const missing = gradebook.students.filter(s => !submitted.has(s.userId));
              const ordered = [...a.submissions].sort((x, y) =>
                Number(y.status === 'SUBMITTED') - Number(x.status === 'SUBMITTED') || y._creationTime - x._creationTime,
              );
              return (
                <Card key={a._id} className="p-5">
                  <div className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-60">
                      <h2 style={{ fontFamily: 'var(--font-sans)', fontSize: 16, fontWeight: 600 }}>{a.title}</h2>
                      {a.description && <p className="mt-1 t-small t-muted" style={{ whiteSpace: 'pre-line' }}>{a.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 t-caption">
                      {a.dueDate && <span className="inline-flex items-center gap-1"><CalendarClock size={13} aria-hidden /> Due {formatDate(a.dueDate)}</span>}
                      <span>{a.submissions.length} of {studentCount} handed in, out of {a.maxGrade}</span>
                    </div>
                  </div>

                  <ul className="flex flex-col gap-2">
                    {ordered.map(sub => (
                      <li key={sub._id}>
                        <button
                          type="button"
                          className={`${rowClass} ui-row-button`}
                          style={rowStyle(true)}
                          onClick={() => openGrade({ submission: sub, assignmentTitle: a.title, maxGrade: a.maxGrade })}
                        >
                          <Avatar name={sub.studentName} src={sub.studentAvatar} size={34} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate" style={{ fontSize: 14, fontWeight: 600 }}>{sub.studentName}</span>
                            <span className="block truncate t-caption">{sub.content}</span>
                          </span>
                          <StatusBadge status={sub.status} grade={sub.grade} max={a.maxGrade} />
                        </button>
                      </li>
                    ))}
                    {missing.map(st => (
                      <li key={st.userId} className={rowClass} style={rowStyle(false)}>
                        <Avatar name={st.name} src={st.avatarUrl} size={34} />
                        <span className="min-w-0 flex-1 truncate t-secondary" style={{ fontSize: 14, fontWeight: 600 }}>{st.name}</span>
                        <StatusBadge max={a.maxGrade} />
                      </li>
                    ))}
                    {a.submissions.length === 0 && missing.length === 0 && (
                      <li className="t-small t-muted">No learners enrolled yet.</li>
                    )}
                  </ul>
                </Card>
              );
            })}
          </div>
        ) : byStudent.length === 0 ? (
          <EmptyState icon={Users} title="No learners enrolled yet" description="Learners appear here once they enrol or hand in work." />
        ) : (
          <div className="flex flex-col gap-4">
            {byStudent.map(st => {
              const done = st.rows.filter(r => r.submission).length;
              return (
                <Card key={st.userId} className="p-5">
                  <div className="mb-4 flex flex-wrap items-center gap-3">
                    <Avatar name={st.name} src={st.avatarUrl} size={40} />
                    <div className="min-w-0 flex-1 basis-40">
                      <Link to={`/profile/${st.userId}`} className="ui-link-quiet block truncate" style={{ fontWeight: 600 }}>{st.name}</Link>
                      <p className="truncate t-caption">{st.email ? `${st.email}, ` : ''}{done} of {st.rows.length} handed in</p>
                    </div>
                    {session && st.userId !== session.userId && (
                      <ButtonLink size="sm" variant="secondary" icon={MessagesSquare} to={`/community?with=${encodeURIComponent(st.userId)}`}>
                        Message
                      </ButtonLink>
                    )}
                  </div>
                  <ul className="flex flex-col gap-2">
                    {st.rows.map(({ assignment, submission }) => (
                      <li key={assignment._id}>
                        {submission ? (
                          <button
                            type="button"
                            className={`${rowClass} ui-row-button`}
                            style={rowStyle(true)}
                            onClick={() => openGrade({ submission, assignmentTitle: assignment.title, maxGrade: assignment.maxGrade })}
                          >
                            <FileText size={16} aria-hidden style={{ color: 'var(--color-text-muted)', flexShrink: 0 }} />
                            <span className="min-w-0 flex-1 truncate" style={{ fontSize: 14, fontWeight: 600 }}>{assignment.title}</span>
                            <StatusBadge status={submission.status} grade={submission.grade} max={assignment.maxGrade} />
                          </button>
                        ) : (
                          <div className={rowClass} style={rowStyle(false)}>
                            <FileText size={16} aria-hidden style={{ color: 'var(--color-text-muted)', flexShrink: 0 }} />
                            <span className="min-w-0 flex-1 truncate t-secondary" style={{ fontSize: 14, fontWeight: 600 }}>{assignment.title}</span>
                            <StatusBadge max={assignment.maxGrade} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? `Grade ${target.submission.studentName}` : 'Grade'}
        description={target ? `${target.assignmentTitle}, handed in ${formatDate(target.submission._creationTime)}` : undefined}
        maxWidth={600}
        footer={
          <>
            {target?.submission.status !== 'RETURNED' && (
              <Button variant="ghost" onClick={returnForChanges} loading={saving === 'return'} disabled={!!saving}>Return for changes</Button>
            )}
            <Button onClick={saveGrade} loading={saving === 'grade'} disabled={!!saving}>Save grade</Button>
          </>
        }
      >
        {target && (
          <div className="flex flex-col gap-5">
            <div className="custom-scrollbar max-h-60 overflow-y-auto p-4 t-small t-secondary" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-deep)', whiteSpace: 'pre-wrap' }}>
              {target.submission.content}
            </div>
            {isWebLink(target.submission.fileUrl) && (
              <a href={target.submission.fileUrl} target="_blank" rel="noopener noreferrer" className="ui-link inline-flex items-center gap-1 t-small" style={{ marginTop: -8 }}>
                Open attachment <ExternalLink size={13} aria-hidden />
              </a>
            )}
            <Field label={`Grade out of ${target.maxGrade}`} htmlFor="grade" error={gradeError && /grade from/.test(gradeError) ? gradeError : null}>
              <Input id="grade" type="number" inputMode="numeric" min={0} max={target.maxGrade} value={grade} onChange={e => setGrade(e.target.value)} className="sm:max-w-[10rem]" />
            </Field>
            <Field label="Feedback" htmlFor="feedback" optional hint="What worked, and one thing to improve.">
              <Textarea id="feedback" rows={4} value={feedback} onChange={e => setFeedback(e.target.value)} />
            </Field>
            {gradeError && !/grade from/.test(gradeError) && <Notice tone="danger">{gradeError}</Notice>}
          </div>
        )}
      </Dialog>

      <Dialog
        open={showNew}
        onClose={closeNew}
        title="New assignment"
        description="Enrolled learners can hand this in from the course page."
        footer={
          <>
            <Button variant="ghost" onClick={closeNew} disabled={creating}>Cancel</Button>
            <Button icon={Plus} onClick={createAssignment} loading={creating}>Create assignment</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Title" htmlFor="new-title">
            <Input id="new-title" value={newTitle} maxLength={160} onChange={e => setNewTitle(e.target.value)} placeholder="Build and deploy an ERC-20 token" />
          </Field>
          <Field label="Instructions" htmlFor="new-desc" optional hint="Say what to hand in and how it will be graded.">
            <Textarea id="new-desc" rows={4} value={newDesc} onChange={e => setNewDesc(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <Field label="Due date" htmlFor="new-due" optional>
              <Input id="new-due" type="date" value={newDue} onChange={e => setNewDue(e.target.value)} />
            </Field>
            <Field label="Max grade" htmlFor="new-max">
              <Input id="new-max" type="number" inputMode="numeric" min={1} max={1000} value={newMax} onChange={e => setNewMax(e.target.value)} />
            </Field>
          </div>
          {createError && <Notice tone="danger">{createError}</Notice>}
        </div>
      </Dialog>
    </div>
  );
};

export default ViewSubmissions;
