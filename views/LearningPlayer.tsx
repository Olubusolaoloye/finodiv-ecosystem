import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, CheckCircle2, ChevronLeft, ChevronRight, Circle, ClipboardList, PlayCircle } from 'lucide-react';
import { api } from '../services/backend';
import { getSession } from '../services/session';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { Course } from '../types';
import { Button, ButtonLink, Card, EmptyState, Notice, PageLoader, Progress } from '../components/ds';
import { plural } from '../lib/format';

interface Lesson {
  _id: string;
  title: string;
  content?: string;
  videoUrl?: string;
  durationMinutes?: number;
  xpReward: number;
  orderIndex: number;
}

function embedUrl(url: string): { kind: 'iframe' | 'video'; src: string } {
  const youtube = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  if (youtube) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${youtube[1]}?rel=0` };
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vimeo) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}` };
  return { kind: 'video', src: url };
}

const LessonVideo: React.FC<{ url: string; title: string; watermark: string }> = ({ url, title, watermark }) => {
  const { kind, src } = embedUrl(url);
  return (
    <div className="relative aspect-video overflow-hidden" style={{ borderRadius: 'var(--radius-lg)', background: '#000' }}>
      {kind === 'iframe' ? (
        <iframe
          src={src}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          loading="lazy"
        />
      ) : (
        <video
          src={src}
          controls
          controlsList="nodownload"
          disablePictureInPicture
          onContextMenu={e => e.preventDefault()}
          className="absolute inset-0 h-full w-full"
        />
      )}
      {watermark && (
        <span aria-hidden className="pointer-events-none absolute right-3 top-3 select-none t-caption" style={{ color: 'rgba(255,255,255,0.45)' }}>
          {watermark}
        </span>
      )}
    </div>
  );
};

const LearningPlayer: React.FC = () => {
  const { id: courseId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const session = getSession();

  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hasProject, setHasProject] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) { navigate(`/courses/${courseId}`, { replace: true }); return; }
    let alive = true;
    (async () => {
      const enrolled = await api.isEnrolled(session.userId, courseId);
      if (!enrolled) { navigate(`/courses/${courseId}`, { replace: true }); return; }
      const [courses, rows, enrollment, assignment] = await Promise.all([
        api.getCourses(),
        convex.query(convexApi.courses.getLessonContent, { sessionToken: session.token, courseId: courseId as Id<'courses'> }).catch(() => []),
        convex.query(convexApi.enrollments.getEnrollment, { sessionToken: session.token, courseId: courseId as Id<'courses'> }).catch(() => null),
        api.getAssignment(courseId).catch(() => null),
      ]);
      if (!alive) return;
      const ordered = ([...rows] as Lesson[]).sort((a, b) => a.orderIndex - b.orderIndex);
      const completed = new Set(enrollment?.completedLessonIds ?? []);
      setCourse(courses.find(c => c.id === courseId) ?? null);
      setLessons(ordered);
      setDone(completed);
      setHasProject(!!assignment);
      setActiveId((ordered.find(l => !completed.has(l._id)) ?? ordered[ordered.length - 1])?._id ?? null);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const index = useMemo(() => (lessons ?? []).findIndex(l => l._id === activeId), [lessons, activeId]);

  if (lessons === null) return <PageLoader label="Loading your course" />;

  const total = lessons.length;
  const completedCount = lessons.filter(l => done.has(l._id)).length;
  const pct = total ? Math.round((completedCount / total) * 100) : 0;
  const lesson = index >= 0 ? lessons[index] : null;
  const isDone = lesson ? done.has(lesson._id) : false;
  const allDone = total > 0 && completedCount === total;

  const goTo = (i: number) => {
    if (i < 0 || i >= total) return;
    setActiveId(lessons[i]._id);
    setError('');
    document.querySelector('.auth-main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const markComplete = async () => {
    if (!session || !lesson || isDone) return;
    setSaving(true);
    setError('');
    try {
      await convex.mutation(convexApi.enrollments.completeLesson, {
        sessionToken: session.token,
        courseId: courseId as Id<'courses'>,
        lessonId: lesson._id as Id<'lessons'>,
      });
      setDone(prev => new Set([...prev, lesson._id]));
      if (index < total - 1) goTo(index + 1);
    } catch {
      setError('Your progress could not be saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!total) {
    return (
      <div className="ui-page">
        <EmptyState
          icon={PlayCircle}
          title="This course has no lessons yet"
          description="The educator is still adding lessons. You are enrolled, so they will appear here as soon as they are published."
          action={<ButtonLink to={`/courses/${courseId}`} variant="secondary">Back to course details</ButtonLink>}
        />
      </div>
    );
  }

  const lessonList = (
    <Card>
      <div className="px-5 pb-4 pt-5" style={{ borderBottom: '1px solid var(--color-border)' }}>
        <p style={{ fontWeight: 600 }}>Lessons</p>
        <p className="mt-0.5 t-caption">{completedCount} of {plural(total, 'lesson')} complete</p>
        <Progress value={pct} label="Course progress" className="mt-3" />
      </div>
      <ol className="custom-scrollbar max-h-[60vh] overflow-y-auto p-2">
        {lessons.map((l, i) => {
          const active = l._id === activeId;
          const complete = done.has(l._id);
          return (
            <li key={l._id}>
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-current={active ? 'step' : undefined}
                className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
                style={{
                  borderRadius: 'var(--radius-md)',
                  background: active ? 'var(--color-accent-soft)' : 'transparent',
                  color: active ? 'var(--color-accent-ink)' : 'var(--color-text-secondary)',
                }}
              >
                {complete
                  ? <CheckCircle2 size={18} aria-label="Completed" style={{ color: 'var(--color-success)', marginTop: 1 }} />
                  : <Circle size={18} aria-hidden style={{ color: active ? 'var(--color-accent)' : 'var(--color-border-strong)', marginTop: 1 }} />}
                <span className="min-w-0 flex-1">
                  <span className="block t-small" style={{ fontWeight: active ? 600 : 500 }}>{i + 1}. {l.title}</span>
                  {l.durationMinutes ? <span className="block t-caption">{l.durationMinutes} min</span> : null}
                </span>
              </button>
            </li>
          );
        })}
        {hasProject && (
          <li>
            <Link to={`/courses/${courseId}`} className="flex items-start gap-3 px-3 py-2.5 t-small" style={{ borderRadius: 'var(--radius-md)', color: 'var(--color-text-secondary)' }}>
              <ClipboardList size={18} aria-hidden style={{ color: 'var(--color-text-muted)', marginTop: 1 }} />
              <span style={{ fontWeight: 500 }}>Final project</span>
            </Link>
          </li>
        )}
      </ol>
    </Card>
  );

  return (
    <div className="ui-page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <ButtonLink to={`/courses/${courseId}`} variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
          {course?.title ?? 'Course details'}
        </ButtonLink>
        <p className="num t-small t-muted">{pct}% complete</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {allDone && (
            <Notice
              tone="success"
              className="mb-6"
              title="You have finished every lesson"
              action={<ButtonLink to={hasProject ? `/courses/${courseId}` : '/certificates'} size="sm" icon={hasProject ? ClipboardList : Award}>{hasProject ? 'Submit your project' : 'Claim certificate'}</ButtonLink>}
            >
              {hasProject ? 'Submit your final project to complete the course.' : 'Your certificate is ready to claim.'}
            </Notice>
          )}

          {lesson && (
            <article>
              <p className="t-small t-muted">Lesson {index + 1} of {total}</p>
              <h1 className="t-title mt-1">{lesson.title}</h1>

              {lesson.videoUrl && (
                <div className="mt-6 no-piracy">
                  <LessonVideo url={lesson.videoUrl} title={lesson.title} watermark={session?.email ?? ''} />
                </div>
              )}

              {lesson.content ? (
                <div className="ui-prose mt-7" style={{ whiteSpace: 'pre-line' }}>{lesson.content}</div>
              ) : !lesson.videoUrl ? (
                <p className="mt-6 t-secondary">This lesson has no notes yet.</p>
              ) : null}

              {error && <Notice tone="danger" className="mt-6">{error}</Notice>}

              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 pt-6" style={{ borderTop: '1px solid var(--color-border)' }}>
                <Button variant="ghost" icon={ChevronLeft} onClick={() => goTo(index - 1)} disabled={index <= 0}>Previous</Button>
                <div className="flex flex-wrap gap-2">
                  {isDone ? (
                    index < total - 1
                      ? <Button iconRight={ChevronRight} onClick={() => goTo(index + 1)}>Next lesson</Button>
                      : <Button variant="secondary" icon={CheckCircle2} disabled>Lesson complete</Button>
                  ) : (
                    <Button icon={CheckCircle2} onClick={markComplete} loading={saving}>
                      Mark complete{lesson.xpReward ? ` (+${lesson.xpReward} XP)` : ''}
                    </Button>
                  )}
                </div>
              </div>
            </article>
          )}
        </div>

        <aside className="lg:sticky lg:top-8 lg:self-start">{lessonList}</aside>
      </div>
    </div>
  );
};

export default LearningPlayer;
