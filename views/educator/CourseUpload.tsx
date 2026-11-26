import React, { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { getSession } from '../../services/session';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { api as convexApi } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { Button, ButtonLink, Card, Field, IconButton, Input, Notice, PageHeader, Select, Textarea } from '../../components/ds';
import { formatNaira, usdToNaira } from '../../lib/format';

interface LessonDraft { key: string; title: string; videoUrl: string; minutes: string; content: string; xp: string }

const CATEGORIES = ['Smart Contracts', 'Security', 'DeFi', 'Marketing', 'Frontend Web3', 'Blockchain Data', 'AI + Web3', 'ZK / L2', 'Community', 'Technical Writing', 'DAO Governance', 'RWA / Tokenization', 'DevRel', 'Gaming'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
const STEPS = ['Details', 'Lessons', 'Project', 'Publish'];

const newLesson = (): LessonDraft => ({ key: crypto.randomUUID(), title: '', videoUrl: '', minutes: '', content: '', xp: '50' });

const CourseUpload: React.FC = () => {
  const session = getSession();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [created, setCreated] = useState<{ id: string; published: boolean } | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [level, setLevel] = useState<typeof LEVELS[number]>('Beginner');
  const [price, setPrice] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [lessons, setLessons] = useState<LessonDraft[]>([newLesson()]);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectBrief, setProjectBrief] = useState('');
  const [projectDue, setProjectDue] = useState('');

  const updateLesson = (key: string, patch: Partial<LessonDraft>) => setLessons(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const moveLesson = (index: number, delta: number) => setLessons(ls => {
    const next = [...ls];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    return next;
  });

  const validateStep = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!title.trim()) e.title = 'Give the course a title.';
      if (description.trim().length < 30) e.description = 'Describe the course in at least 30 characters.';
      if (price && (Number.isNaN(Number(price)) || Number(price) < 0)) e.price = 'Enter a price of 0 or more.';
    }
    if (s === 1) {
      lessons.forEach((l, i) => { if (!l.title.trim()) e[`lesson-${l.key}`] = `Lesson ${i + 1} needs a title.`; });
    }
    if (s === 2 && (projectTitle.trim() || projectBrief.trim())) {
      if (!projectTitle.trim()) e.projectTitle = 'Give the project a title, or clear the brief to skip it.';
      if (!projectBrief.trim()) e.projectBrief = 'Tell learners what to submit.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => { if (validateStep(step)) setStep(s => s + 1); };

  const totalMinutes = lessons.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);

  const save = async (publish: boolean) => {
    if (!session) return;
    setFailure('');
    try {
      setSaving('Creating the course');
      const profile = await convex.query(convexApi.profiles.getByUserId, { userId: session.userId }).catch(() => null);
      const courseId = await convex.mutation(convexApi.courses.create, {
        title: title.trim(),
        description: description.trim(),
        instructorId: session.userId,
        instructorName: profile?.name || session.email?.split('@')[0] || 'FINODIV educator',
        price: Number(price) || 0,
        category,
        level,
        duration: totalMinutes ? `${Math.round((totalMinutes / 60) * 10) / 10}h` : `${lessons.length} lessons`,
        imageUrl: imageUrl.trim() || undefined,
      });

      for (const [i, lesson] of lessons.entries()) {
        setSaving(`Adding lesson ${i + 1} of ${lessons.length}`);
        await convex.mutation(convexApi.courses.addLesson, {
          courseId,
          title: lesson.title.trim(),
          content: lesson.content.trim() || undefined,
          videoUrl: lesson.videoUrl.trim() || undefined,
          durationMinutes: Number(lesson.minutes) || undefined,
          orderIndex: i,
          xpReward: Math.max(0, Number(lesson.xp) || 0),
        });
      }

      if (projectTitle.trim()) {
        setSaving('Adding the project');
        await convex.mutation(convexApi.submissions.createAssignment, {
          courseId,
          title: projectTitle.trim(),
          description: projectBrief.trim(),
          dueDate: projectDue ? new Date(projectDue).getTime() : undefined,
          maxGrade: 100,
          createdBy: session.userId,
        });
      }

      if (publish) {
        setSaving('Publishing');
        await convex.mutation(convexApi.courses.publish, { id: courseId as Id<'courses'>, instructorId: session.userId });
      }
      setCreated({ id: courseId as string, published: publish });
    } catch (e) {
      setFailure(errorMessage(e, 'The course was not saved. Check your connection and try again.'));
    } finally {
      setSaving(null);
    }
  };

  if (created) {
    return (
      <div className="ui-page">
        <Card className="mx-auto max-w-lg p-8 text-center" style={{ borderRadius: 'var(--radius-xl)' }}>
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'var(--color-success-soft)', color: 'var(--color-success)' }}>
            <CheckCircle2 size={28} aria-hidden />
          </span>
          <h1 className="t-h2 mt-5" style={{ fontSize: 30 }}>{created.published ? 'Your course is live' : 'Draft saved'}</h1>
          <p className="mt-2 t-secondary">
            {created.published ? 'Learners can find it in the catalog and enrol straight away.' : 'Publish it from your teaching page when you are ready.'}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {created.published && <ButtonLink to={`/courses/${created.id}`}>View course</ButtonLink>}
            <ButtonLink to="/educator" variant="secondary">Back to teaching</ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="ui-page">
      <PageHeader title="New course" description="Add the details, lessons and an optional project, then publish." back={{ to: '/educator', label: 'Teaching' }} />

      <ol className="mb-8 flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => i < step && setStep(i)}
              aria-current={i === step ? 'step' : undefined}
              className="ui-chip"
              aria-pressed={i === step}
              style={i < step ? { borderColor: 'var(--color-success)', color: 'var(--color-success)' } : undefined}
            >
              {i < step ? <CheckCircle2 aria-hidden /> : <span className="num">{i + 1}</span>} {label}
            </button>
          </li>
        ))}
      </ol>

      <Card className="p-6 sm:p-8">
        {step === 0 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Course title" htmlFor="c-title" error={errors.title} className="sm:col-span-2">
              <Input id="c-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Advanced Solidity Development" maxLength={90} />
            </Field>
            <Field label="Description" htmlFor="c-desc" error={errors.description} hint="What learners will be able to do when they finish." className="sm:col-span-2">
              <Textarea id="c-desc" rows={4} value={description} onChange={e => setDescription(e.target.value)} />
            </Field>
            <Field label="Category" htmlFor="c-cat">
              <Select id="c-cat" value={category} onChange={e => setCategory(e.target.value)}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Level" htmlFor="c-level">
              <Select id="c-level" value={level} onChange={e => setLevel(e.target.value as typeof LEVELS[number])}>
                {LEVELS.map(l => <option key={l}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Price in US dollars" htmlFor="c-price" error={errors.price} hint={Number(price) > 0 ? `Learners see ${formatNaira(usdToNaira(Number(price)))}.` : 'Leave empty or 0 for a free course.'}>
              <Input id="c-price" type="number" inputMode="decimal" min="0" step="1" value={price} onChange={e => setPrice(e.target.value)} />
            </Field>
            <Field label="Cover image link" htmlFor="c-image" optional hint="A link to a 16:9 image. Without one we use a photo for the category.">
              <Input id="c-image" type="url" value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://" />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4">
            <p className="t-small t-secondary">Lessons play in this order. Paste a YouTube, Vimeo or direct video link, or write the lesson as notes.</p>
            {lessons.map((lesson, i) => (
              <div key={lesson.key} className="p-4 sm:p-5" style={{ borderRadius: 'var(--radius-lg)', border: '1px solid var(--color-border)', background: 'var(--color-bg-primary)' }}>
                <div className="flex items-center justify-between gap-3">
                  <p style={{ fontWeight: 600 }}>Lesson {i + 1}</p>
                  <div className="flex items-center">
                    <IconButton icon={ArrowUp} label="Move lesson up" disabled={i === 0} onClick={() => moveLesson(i, -1)} />
                    <IconButton icon={ArrowDown} label="Move lesson down" disabled={i === lessons.length - 1} onClick={() => moveLesson(i, 1)} />
                    <IconButton icon={Trash2} label="Remove lesson" disabled={lessons.length === 1} onClick={() => setLessons(ls => ls.filter(l => l.key !== lesson.key))} />
                  </div>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_7rem]">
                  <Field label="Title" htmlFor={`l-title-${lesson.key}`} error={errors[`lesson-${lesson.key}`]}>
                    <Input id={`l-title-${lesson.key}`} value={lesson.title} onChange={e => updateLesson(lesson.key, { title: e.target.value })} />
                  </Field>
                  <Field label="Minutes" htmlFor={`l-min-${lesson.key}`} optional>
                    <Input id={`l-min-${lesson.key}`} type="number" min="0" inputMode="numeric" value={lesson.minutes} onChange={e => updateLesson(lesson.key, { minutes: e.target.value })} />
                  </Field>
                  <Field label="XP" htmlFor={`l-xp-${lesson.key}`}>
                    <Input id={`l-xp-${lesson.key}`} type="number" min="0" inputMode="numeric" value={lesson.xp} onChange={e => updateLesson(lesson.key, { xp: e.target.value })} />
                  </Field>
                  <Field label="Video link" htmlFor={`l-video-${lesson.key}`} optional className="sm:col-span-3">
                    <Input id={`l-video-${lesson.key}`} type="url" value={lesson.videoUrl} onChange={e => updateLesson(lesson.key, { videoUrl: e.target.value })} placeholder="https://youtu.be/…" />
                  </Field>
                  <Field label="Notes" htmlFor={`l-notes-${lesson.key}`} optional className="sm:col-span-3">
                    <Textarea id={`l-notes-${lesson.key}`} rows={3} value={lesson.content} onChange={e => updateLesson(lesson.key, { content: e.target.value })} style={{ minHeight: 88 }} />
                  </Field>
                </div>
              </div>
            ))}
            <Button variant="secondary" icon={Plus} onClick={() => setLessons(ls => [...ls, newLesson()])} className="self-start">Add a lesson</Button>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-5">
            <p className="t-small t-secondary">Optional. Learners submit their project from the course page and you grade it from your teaching page.</p>
            <Field label="Project title" htmlFor="p-title" error={errors.projectTitle}>
              <Input id="p-title" value={projectTitle} onChange={e => setProjectTitle(e.target.value)} placeholder="Build and deploy an ERC-20 token" />
            </Field>
            <Field label="Brief" htmlFor="p-brief" error={errors.projectBrief} hint="What to build and what to submit, for example a GitHub link and a short write-up.">
              <Textarea id="p-brief" rows={5} value={projectBrief} onChange={e => setProjectBrief(e.target.value)} />
            </Field>
            <Field label="Due date" htmlFor="p-due" optional>
              <Input id="p-due" type="date" value={projectDue} onChange={e => setProjectDue(e.target.value)} className="sm:max-w-xs" />
            </Field>
          </div>
        )}

        {step === 3 && (
          <div>
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {[
                ['Title', title],
                ['Category and level', `${category}, ${level}`],
                ['Price', Number(price) > 0 ? `${formatNaira(usdToNaira(Number(price)))} (US$${Number(price)})` : 'Free'],
                ['Lessons', `${lessons.length}${totalMinutes ? `, about ${totalMinutes} minutes` : ''}`],
                ['Project', projectTitle.trim() || 'None'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="t-caption">{label}</dt>
                  <dd className="mt-0.5" style={{ fontWeight: 500 }}>{value}</dd>
                </div>
              ))}
            </dl>
            {failure && <Notice tone="danger" className="mt-6">{failure}</Notice>}
            {saving && <p className="mt-6 t-small t-muted" aria-live="polite">{saving}…</p>}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 pt-6" style={{ borderTop: '1px solid var(--color-border)' }}>
          {step > 0 ? <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(s => s - 1)} disabled={!!saving}>Back</Button> : <span />}
          {step < 3 ? (
            <Button onClick={next}>Continue</Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => save(false)} disabled={!!saving}>Save as draft</Button>
              <Button onClick={() => save(true)} loading={!!saving}>Publish course</Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default CourseUpload;
