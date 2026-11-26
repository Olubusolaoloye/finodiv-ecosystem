import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { BookOpen, ExternalLink, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { sessionToken } from '../../services/session';
import { api as convexApi } from '../../convex/_generated/api';
import {
  Badge, Button, ButtonLink, Card, Dialog, EmptyState, Field, IconButton, Input, Notice, PageHeader, Select, Skeleton, Textarea,
} from '../../components/ds';
import { formatNaira, plural, usdToNaira } from '../../lib/format';
import { photoForCategory, photoUrl } from '../../lib/images';

type Course = FunctionReturnType<typeof convexApi.courses.listPublished>[number];
type Level = Course['level'];

const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

interface Draft { title: string; description: string; category: string; level: Level; price: string; imageUrl: string }

const toDraft = (c: Course): Draft => ({
  title: c.title, description: c.description, category: c.category, level: c.level,
  price: String(c.price ?? 0), imageUrl: c.imageUrl ?? '',
});

const priceLabel = (usd: number) => (usd > 0 ? `${formatNaira(usdToNaira(usd))} ($${usd})` : 'Free');

const Thumb: React.FC<{ course: Course }> = ({ course }) => {
  const photo = photoForCategory(course.category);
  const src = course.imageUrl && /^https?:\/\//i.test(course.imageUrl) ? course.imageUrl : photoUrl(photo.id, 160, 112);
  return <img src={src} alt="" loading="lazy" className="h-14 w-20 shrink-0 object-cover" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-deep)' }} />;
};

const ManageCourses: React.FC = () => {
  const courses = useQuery(convexApi.courses.listPublished, { limit: 100 });
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  const [editing, setEditing] = useState<Course | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const [deleting, setDeleting] = useState<Course | null>(null);
  const [removing, setRemoving] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [toast, setToast] = useState('');

  const categories = useMemo(() => Array.from(new Set((courses ?? []).map(c => c.category))).sort(), [courses]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(courses ?? [])]
      .filter(c => (!category || c.category === category) && (!q || [c.title, c.category, c.instructorName].some(v => v.toLowerCase().includes(q))))
      .sort((a, b) => b.enrolledCount - a.enrolledCount || a.title.localeCompare(b.title));
  }, [courses, query, category]);

  const openEdit = (c: Course) => { setEditing(c); setDraft(toDraft(c)); setEditError(''); };
  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setDraft(d => (d ? { ...d, [key]: e.target.value } : d));

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !draft) return;
    const price = Number(draft.price);
    if (!draft.title.trim()) { setEditError('Give the course a title.'); return; }
    if (!Number.isFinite(price) || price < 0) { setEditError('Enter a price of 0 or more, in US dollars.'); return; }
    if (draft.imageUrl.trim() && !/^https:\/\//i.test(draft.imageUrl.trim())) { setEditError('The cover image must be an https:// link.'); return; }
    setSaving(true);
    setEditError('');
    try {
      await convex.mutation(convexApi.courses.update, {
        sessionToken: sessionToken(),
        id: editing._id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category.trim() || editing.category,
        level: draft.level,
        price,
        imageUrl: draft.imageUrl.trim() || undefined,
      });
      setToast(`Saved "${draft.title.trim()}".`);
      setEditing(null);
    } catch (err) {
      setEditError(errorMessage(err, 'The changes were not saved. Try again.'));
    }
    setSaving(false);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setRemoving(true);
    setDeleteError('');
    try {
      await convex.mutation(convexApi.courses.deleteById, { sessionToken: sessionToken(), id: deleting._id });
      setToast(`Deleted "${deleting.title}".`);
      setDeleting(null);
    } catch (err) {
      setDeleteError(errorMessage(err, 'The course was not deleted. Try again.'));
    }
    setRemoving(false);
  };

  return (
    <div className="ui-page">
      <PageHeader
        title="Courses"
        description="Every published course in the catalog. Edit the details learners see, or remove a course."
        actions={<ButtonLink to="/educator/upload" icon={Plus}>New course</ButtonLink>}
      />

      {toast && (
        <Notice tone="success" className="mb-6" action={<button type="button" className="ui-link t-small" onClick={() => setToast('')}>Dismiss</button>}>
          {toast}
        </Notice>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="course-search" className="visually-hidden">Search courses</label>
          <Input id="course-search" icon={Search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by title, category or educator" />
        </div>
        <div>
          <label htmlFor="course-category" className="visually-hidden">Category</label>
          <Select id="course-category" value={category} onChange={e => setCategory(e.target.value)} className="sm:w-52" disabled={!categories.length}>
            <option value="">All categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
      </div>

      <p className="mt-6 mb-3 t-small t-muted" aria-live="polite">
        {courses === undefined ? 'Loading courses' : `${plural(shown.length, 'course')}. Drafts stay with their educator until they are published.`}
      </p>

      {courses === undefined ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" style={{ borderRadius: 'var(--radius-lg)' }} />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={courses.length ? 'No courses match' : 'No published courses yet'}
          description={courses.length ? 'Try another search or category.' : 'Create a course and publish it, or ask an educator to publish theirs.'}
          action={courses.length
            ? <Button variant="secondary" onClick={() => { setQuery(''); setCategory(''); }}>Clear filters</Button>
            : <ButtonLink to="/educator/upload" icon={Plus}>New course</ButtonLink>}
        />
      ) : (
        <Card>
          <ul>
            {shown.map((c, i) => (
              <li key={c._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4 sm:px-5" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                <Thumb course={c} />
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate" style={{ fontWeight: 600 }}>{c.title}</p>
                  <p className="truncate t-caption">{c.category}, {c.level}, by {c.instructorName || 'FINODIV'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{priceLabel(c.price)}</Badge>
                  <Badge tone={c.enrolledCount ? 'accent' : 'neutral'}>{plural(c.enrolledCount, 'learner')}</Badge>
                </div>
                <div className="flex items-center gap-1">
                  <Link to={`/courses/${c._id}`} className="ui-iconbtn" aria-label={`Open ${c.title}`} title="Open course page">
                    <ExternalLink aria-hidden />
                  </Link>
                  <IconButton icon={Pencil} label={`Edit ${c.title}`} onClick={() => openEdit(c)} />
                  <IconButton icon={Trash2} label={`Delete ${c.title}`} onClick={() => { setDeleting(c); setDeleteError(''); }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog
        open={!!editing && !!draft}
        onClose={() => setEditing(null)}
        title="Edit course"
        description="Changes show in the catalog straight away."
        maxWidth={640}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
            <Button type="submit" form="edit-course" loading={saving}>Save changes</Button>
          </>
        }
      >
        {draft && (
          <form id="edit-course" onSubmit={saveEdit} noValidate className="grid gap-5 sm:grid-cols-2">
            <Field label="Title" htmlFor="edit-title" className="sm:col-span-2">
              <Input id="edit-title" value={draft.title} onChange={set('title')} maxLength={120} />
            </Field>
            <Field label="Description" htmlFor="edit-description" className="sm:col-span-2">
              <Textarea id="edit-description" rows={4} value={draft.description} onChange={set('description')} />
            </Field>
            <Field label="Category" htmlFor="edit-category">
              <Input id="edit-category" value={draft.category} onChange={set('category')} list="course-categories" maxLength={60} />
              <datalist id="course-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Level" htmlFor="edit-level">
              <Select id="edit-level" value={draft.level} onChange={set('level')}>
                {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              </Select>
            </Field>
            <Field
              label="Price in US dollars"
              htmlFor="edit-price"
              hint={Number(draft.price) > 0 ? `Learners pay ${formatNaira(usdToNaira(Number(draft.price)))}.` : 'Set 0 to make the course free.'}
            >
              <Input id="edit-price" type="number" inputMode="decimal" min={0} step="1" value={draft.price} onChange={set('price')} />
            </Field>
            <Field label="Cover image link" htmlFor="edit-image" optional hint="An https:// link. Leave empty to use the category photo.">
              <Input id="edit-image" type="url" value={draft.imageUrl} onChange={set('imageUrl')} placeholder="https://" />
            </Field>
            {editError && <Notice tone="danger" className="sm:col-span-2">{editError}</Notice>}
          </form>
        )}
      </Dialog>

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this course?"
        description={deleting
          ? `"${deleting.title}" leaves the catalog${deleting.enrolledCount ? ` and its ${plural(deleting.enrolledCount, 'enrolled learner')} lose access` : ''}. This cannot be undone.`
          : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={removing}>Keep course</Button>
            <Button variant="danger" icon={Trash2} onClick={confirmDelete} loading={removing}>Delete course</Button>
          </>
        }
      >
        {deleteError ? <Notice tone="danger">{deleteError}</Notice> : null}
      </Dialog>
    </div>
  );
};

export default ManageCourses;
