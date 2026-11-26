import React, { useMemo, useState } from 'react';
import { SearchX, Search } from 'lucide-react';
import { useCourses } from '../lib/useCourses';
import CourseCard, { CourseCardSkeleton } from '../components/course/CourseCard';
import { Button, EmptyState, Input, PageHeader, Select, Tabs } from '../components/ds';
import { plural } from '../lib/format';

type Sort = 'recommended' | 'price-asc' | 'price-desc' | 'title';
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const hoursOf = (duration?: string) => {
  const match = /(\d+(?:\.\d+)?)/.exec(duration ?? '');
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
};

const CourseList: React.FC = () => {
  const { courses, loading } = useCourses();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [level, setLevel] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');

  const categories = useMemo(() => Array.from(new Set(courses.map(c => c.category).filter(Boolean))).sort(), [courses]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = courses.filter(c =>
      (category === 'all' || c.category === category) &&
      (!level || c.level === level) &&
      (!q || [c.title, c.description, c.category, c.instructor].some(v => v?.toLowerCase().includes(q))),
    );
    const sorted = [...filtered];
    if (sort === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'recommended') sorted.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || hoursOf(a.duration) - hoursOf(b.duration));
    return sorted;
  }, [courses, query, category, level, sort]);

  const filtersActive = query !== '' || category !== 'all' || level !== '';
  const clearFilters = () => { setQuery(''); setCategory('all'); setLevel(''); };

  return (
    <div className="ui-page">
      <PageHeader
        title="Courses"
        description="Every course lists its level, length and price before you sign up. Pay in Naira and work through the lessons at your own pace."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <label htmlFor="course-search" className="visually-hidden">Search courses</label>
          <Input
            id="course-search"
            icon={Search}
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by title, topic or educator"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div>
            <label htmlFor="course-level" className="visually-hidden">Level</label>
            <Select id="course-level" value={level} onChange={e => setLevel(e.target.value)} className="sm:w-44">
              <option value="">All levels</option>
              {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="course-sort" className="visually-hidden">Sort by</label>
            <Select id="course-sort" value={sort} onChange={e => setSort(e.target.value as Sort)} className="sm:w-52">
              <option value="recommended">Beginner first</option>
              <option value="price-asc">Price, low to high</option>
              <option value="price-desc">Price, high to low</option>
              <option value="title">Title, A to Z</option>
            </Select>
          </div>
        </div>
      </div>

      {categories.length > 1 && (
        <Tabs
          className="mt-6"
          label="Filter by category"
          value={category}
          onChange={setCategory}
          items={[{ value: 'all', label: 'All categories' }, ...categories.map(c => ({ value: c, label: c, count: courses.filter(x => x.category === c).length }))]}
        />
      )}

      <div className="mt-6 flex min-h-[28px] flex-wrap items-center justify-between gap-3">
        <p className="t-small t-muted" aria-live="polite">
          {loading ? 'Loading courses' : `${plural(results.length, 'course')}${filtersActive ? ' match your filters' : ''}`}
        </p>
        {filtersActive && <button type="button" className="ui-link t-small" onClick={clearFilters}>Clear filters</button>}
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 6 }, (_, i) => <CourseCardSkeleton key={i} />)
          : results.map(course => <CourseCard key={course.id} course={course} />)}
      </div>

      {!loading && results.length === 0 && (
        <EmptyState
          icon={SearchX}
          title={courses.length ? 'No courses match those filters' : 'No courses are open yet'}
          description={courses.length ? 'Try a different search term or level, or clear the filters to see every course.' : 'New courses are being prepared. Check back soon.'}
          action={courses.length ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
        />
      )}
    </div>
  );
};

export default CourseList;
