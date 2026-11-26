import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { ArrowLeft, Award, BarChart3, BookOpen, ClipboardList, Clock, MessagesSquare, PlayCircle, SendHorizonal, Trophy, UserRound } from 'lucide-react';
import { api } from '../services/backend';
import { getSession, sessionToken } from '../services/session';
import { convex } from '../services/convex';
import { errorMessage } from '../services/errors';
import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { Course } from '../types';
import { Badge, Button, ButtonLink, Card, EmptyState, Field, Notice, PageLoader, Textarea } from '../components/ds';
import { CoursePrice } from '../components/course/CourseCard';
import { formatDuration } from '../lib/useCourses';
import { formatDate, plural } from '../lib/format';
import { mailto } from '../lib/site';

interface LessonRow { _id: string; title: string; durationMinutes?: number; xpReward: number; orderIndex: number }
interface AssignmentRow { _id: Id<'assignments'>; title: string; description: string; dueDate?: number; maxGrade: number }
interface MySubmission { assignmentId: string; status: 'SUBMITTED' | 'GRADED' | 'RETURNED'; grade?: number; feedback?: string; content: string }

const PREREQUISITES: Record<string, (category: string) => string> = {
  Beginner: () => 'No experience needed. The first lessons start from the basics.',
  Intermediate: category => `You should be comfortable with the basics of ${category.toLowerCase()} before you start.`,
  Advanced: category => `You should already have hands-on experience with ${category.toLowerCase()}.`,
};

// Placeholder catalogue courses use short ids; only real Convex ids can be queried.
const isConvexId = (id: string) => /^[a-z0-9]{20,}$/.test(id);

const AssignmentCard: React.FC<{ assignment: AssignmentRow; submission?: MySubmission; courseId: string; userId: string }> = ({
  assignment, submission, courseId, userId,
}) => {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const graded = submission?.status === 'GRADED';
  const fieldId = `answer-${assignment._id}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await convex.mutation(convexApi.submissions.submit, {
        assignmentId: assignment._id,
        courseId: courseId as Id<'courses'>,
        sessionToken: sessionToken(),
        content: text.trim(),
      });
      setText('');
    } catch (err) {
      setError(errorMessage(err, 'Your work was not submitted. Try again.'));
    }
    setSubmitting(false);
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>{assignment.title}</h3>
        <div className="flex flex-wrap gap-2">
          {assignment.dueDate && <Badge>Due {formatDate(assignment.dueDate)}</Badge>}
          <Badge>Out of {assignment.maxGrade}</Badge>
        </div>
      </div>
      {assignment.description && <p className="mt-2 t-secondary" style={{ whiteSpace: 'pre-line' }}>{assignment.description}</p>}

      {submission && (
        <div className="mt-5">
          {graded ? (
            <Notice tone="success" title={`Graded ${submission.grade ?? 0}/${assignment.maxGrade}`}>
              {submission.feedback || 'Your educator did not leave written feedback.'}
            </Notice>
          ) : submission.status === 'RETURNED' ? (
            <Notice tone="warning" title="Returned for changes">
              {submission.feedback || 'Your educator asked for changes. Update your work and submit it again.'}
            </Notice>
          ) : (
            <Notice tone="info" title="Submitted">
              Your educator will grade it and leave feedback here. You can update your answer until then.
            </Notice>
          )}
        </div>
      )}

      {!graded && (
        <form onSubmit={submit} className="mt-5">
          <Field
            label={submission ? 'Update your answer' : 'Your answer'}
            htmlFor={fieldId}
            hint="Paste a link to your work and explain your approach."
          >
            <Textarea id={fieldId} rows={5} value={text} onChange={e => setText(e.target.value)} />
          </Field>
          {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
          <Button type="submit" className="mt-4" loading={submitting} disabled={!text.trim()} icon={SendHorizonal}>
            {submission ? 'Resubmit' : 'Submit work'}
          </Button>
        </form>
      )}
    </Card>
  );
};

const CourseDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const courseId = id ?? '';
  const userId = getSession()?.userId ?? null;
  const realCourse = isConvexId(courseId);

  const [course, setCourse] = useState<Course | null | undefined>(undefined);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [enrolled, setEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const assignments = useQuery(
    convexApi.submissions.listAssignmentsByCourse,
    realCourse ? { courseId: courseId as Id<'courses'> } : 'skip',
  );
  const mine = useQuery(convexApi.submissions.listByUser, userId && enrolled && realCourse ? { sessionToken: sessionToken() } : 'skip');

  useEffect(() => {
    let alive = true;
    api.getCourses().then(list => { if (alive) setCourse(list.find(c => c.id === courseId) ?? null); });
    if (realCourse) {
      convex.query(convexApi.courses.getLessons, { courseId: courseId as Id<'courses'> })
        .then(rows => { if (alive) setLessons([...rows].sort((a, b) => a.orderIndex - b.orderIndex) as LessonRow[]); })
        .catch(() => { if (alive) setLessons([]); });
    }
    return () => { alive = false; };
  }, [courseId, realCourse]);

  useEffect(() => {
    if (!userId) return;
    api.isEnrolled(userId, courseId).then(setEnrolled);
  }, [userId, courseId]);

  const handleEnroll = async () => {
    if (!userId) { navigate('/login', { state: { mode: 'signup' } }); return; }
    setEnrolling(true);
    await api.enrollCourse(userId, courseId);
    setEnrolled(true);
    setEnrolling(false);
    navigate(`/learning/${courseId}`);
  };

  if (course === undefined) return <PageLoader label="Loading course" />;

  if (course === null) {
    return (
      <div className="ui-page">
        <EmptyState
          icon={BookOpen}
          title="We could not find that course"
          description="It may have been unpublished or the link may be wrong."
          action={<ButtonLink to="/courses">Browse all courses</ButtonLink>}
        />
      </div>
    );
  }

  const projectCount = assignments?.length ?? 0;
  const totalMinutes = lessons.reduce((sum, l) => sum + (l.durationMinutes ?? 0), 0);
  const prerequisite = (PREREQUISITES[course.level] ?? PREREQUISITES.Beginner)(course.category || 'the subject');

  const included = [
    { icon: PlayCircle, text: lessons.length ? `${plural(lessons.length, 'lesson')} of video and written notes` : 'Video lessons and written notes' },
    ...(projectCount ? [{ icon: ClipboardList, text: projectCount === 1 ? 'A project, graded with written feedback' : `${projectCount} assignments, graded with written feedback` }] : []),
    { icon: Award, text: 'A certificate you can claim to your wallet when you finish' },
    { icon: Trophy, text: 'XP for every lesson you complete' },
    { icon: MessagesSquare, text: 'Access to the FINODIV learner chats' },
  ];

  const enrolPanel = (
    <Card className="p-6" style={{ borderRadius: 'var(--radius-xl)' }}>
      <CoursePrice usd={course.price} size="lg" />
      <div className="mt-5">
        {enrolled ? (
          <ButtonLink to={`/learning/${courseId}`} size="lg" block icon={PlayCircle}>Continue learning</ButtonLink>
        ) : (
          <Button size="lg" block onClick={handleEnroll} loading={enrolling}>
            {userId ? 'Enrol now' : 'Sign up to enrol'}
          </Button>
        )}
      </div>
      <p className="mt-3 t-caption">
        {enrolled ? 'You are enrolled. Your progress is saved as you go.' : 'You can start the first lesson as soon as you enrol.'}
      </p>
      <div className="mt-6 pt-5" style={{ borderTop: '1px solid var(--color-border)' }}>
        <p className="t-small t-secondary">Questions about this course or paying in instalments?</p>
        <a href={mailto(`Question about ${course.title}`)} className="ui-link t-small mt-1 inline-block">Email the FINODIV team</a>
      </div>
    </Card>
  );

  return (
    <div className="ui-page">
      <ButtonLink to="/courses" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3 mb-6">All courses</ButtonLink>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {course.category && <Badge tone="accent">{course.category}</Badge>}
            {course.level && <Badge>{course.level}</Badge>}
          </div>
          <h1 className="t-h1 mt-4">{course.title}</h1>
          <p className="t-lead mt-4" style={{ maxWidth: '60ch' }}>{course.description}</p>

          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            {[
              { icon: Clock, label: 'Length', value: totalMinutes ? `${Math.round(totalMinutes / 60 * 10) / 10} hours` : formatDuration(course.duration) || 'Self-paced' },
              { icon: BarChart3, label: 'Level', value: course.level || 'All levels' },
              { icon: UserRound, label: 'Taught by', value: course.instructor || 'FINODIV' },
              { icon: Award, label: 'On completion', value: 'Certificate' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label}>
                <dt className="flex items-center gap-1.5 t-caption"><Icon size={14} aria-hidden /> {label}</dt>
                <dd className="mt-1" style={{ fontWeight: 600, fontSize: 15 }}>{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 lg:hidden">{enrolPanel}</div>

          <section className="mt-12" aria-labelledby="lessons-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="lessons-heading" style={{ fontSize: 22, letterSpacing: '-0.02em' }}>Lessons</h2>
              {lessons.length > 0 && <p className="t-small t-muted">{plural(lessons.length, 'lesson')}</p>}
            </div>
            {lessons.length ? (
              <ol className="mt-4 overflow-hidden" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', background: 'var(--color-bg-card)' }}>
                {lessons.map((lesson, i) => (
                  <li key={lesson._id} className="flex items-center gap-4 px-4 py-3.5 sm:px-5" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <span className="num w-6 shrink-0 t-small t-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1" style={{ fontWeight: 500 }}>{lesson.title}</span>
                    {lesson.durationMinutes ? <span className="num shrink-0 t-caption">{lesson.durationMinutes} min</span> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 t-secondary">The lesson list appears here once the educator publishes the lessons.</p>
            )}
          </section>

          <section className="mt-12" aria-labelledby="included-heading">
            <h2 id="included-heading" style={{ fontSize: 22, letterSpacing: '-0.02em' }}>What is included</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {included.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 t-secondary">
                  <Icon size={19} aria-hidden style={{ color: 'var(--color-accent)', marginTop: 2 }} />
                  {text}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-12" aria-labelledby="before-heading">
            <h2 id="before-heading" style={{ fontSize: 22, letterSpacing: '-0.02em' }}>Before you start</h2>
            <ul className="mt-4 flex flex-col gap-2 t-secondary">
              <li>{prerequisite}</li>
              <li>A phone or computer with a steady internet connection.</li>
              <li>A crypto wallet only if you want to claim your certificate as an NFT.</li>
            </ul>
          </section>

          {enrolled && userId && projectCount > 0 && (
            <section className="mt-12" aria-labelledby="project-heading">
              <h2 id="project-heading" style={{ fontSize: 22, letterSpacing: '-0.02em' }}>
                {projectCount === 1 ? 'Your project' : 'Your assignments'}
              </h2>
              <div className="mt-4 flex flex-col gap-4">
                {assignments!.map(a => (
                  <AssignmentCard
                    key={a._id}
                    assignment={a}
                    courseId={courseId}
                    userId={userId}
                    submission={mine?.find(s => s.assignmentId === a._id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className={userId ? 'sticky top-8' : 'sticky top-24'}>{enrolPanel}</div>
        </aside>
      </div>
    </div>
  );
};

export default CourseDetail;
