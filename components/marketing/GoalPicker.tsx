import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { BarChart3, BookOpen, Clock, Code2, Layers, Megaphone, ShieldCheck, UserRound } from 'lucide-react';
import { ButtonLink, Skeleton } from '../ds';
import { CoursePrice } from '../course/CourseCard';
import { formatDuration, useCourses } from '../../lib/useCourses';
import { photoForCategory } from '../../lib/images';
import { PhotoImg } from './Media';

const GOALS: Record<string, { label: string; icon: LucideIcon }> = {
  'Smart Contracts': { label: 'Build smart contracts', icon: Code2 },
  Security: { label: 'Audit smart contracts', icon: ShieldCheck },
  DeFi: { label: 'Understand DeFi', icon: Layers },
  Marketing: { label: 'Grow a Web3 product', icon: Megaphone },
};

const goalFor = (category: string) => GOALS[category] ?? { label: category, icon: BookOpen };

const GoalPicker: React.FC = () => {
  const { courses, loading } = useCourses();
  const categories = useMemo(() => {
    const order = Object.keys(GOALS);
    return Array.from(new Set<string>(courses.map(c => c.category).filter(Boolean)))
      .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  }, [courses]);
  const [picked, setPicked] = useState<string | null>(null);
  const active = picked && categories.includes(picked) ? picked : categories[0];
  const inCategory = courses.filter(c => c.category === active);
  const course = inCategory[0];
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + categories.length) % categories.length;
    setPicked(categories[next]);
    tabs.current[next]?.focus();
  };

  return (
    <section id="courses" className="ui-section" style={{ background: 'var(--color-bg-deep)', borderBlock: '1px solid var(--color-border)' }}>
      <div className="ui-container">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="t-h2">What do you want to learn?</h2>
          <Link to="/courses" className="ui-link">See all courses</Link>
        </div>

        <div role="tablist" aria-label="Pick a goal" className="ui-scroll-x mt-8 gap-2 pb-1">
          {loading
            ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 w-52 shrink-0" style={{ borderRadius: 999 }} />)
            : categories.map((category, i) => {
              const { label, icon: Icon } = goalFor(category);
              const selected = category === active;
              return (
                <button
                  key={category}
                  ref={el => { tabs.current[i] = el; }}
                  role="tab"
                  type="button"
                  id={`goal-tab-${i}`}
                  aria-selected={selected}
                  aria-controls="goal-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setPicked(category)}
                  onKeyDown={e => onKey(e, i)}
                  className="inline-flex shrink-0 items-center gap-2.5 px-5"
                  style={{
                    height: 50,
                    borderRadius: 999,
                    border: `1px solid ${selected ? 'transparent' : 'var(--color-border-strong)'}`,
                    background: selected ? 'var(--color-accent-solid)' : 'var(--color-bg-card)',
                    color: selected ? '#FFFFFF' : 'var(--color-text-primary)',
                    fontWeight: 600,
                    fontSize: 15,
                    cursor: 'pointer',
                    transition: 'background-color 0.2s, color 0.2s, border-color 0.2s',
                  }}
                >
                  <Icon size={18} aria-hidden /> {label}
                </button>
              );
            })}
        </div>

        <div
          id="goal-panel"
          role="tabpanel"
          aria-labelledby={`goal-tab-${Math.max(0, categories.indexOf(active))}`}
          className="ui-card mt-6 grid overflow-hidden lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]"
          style={{ borderRadius: 24 }}
        >
          <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[440px]" style={{ background: 'var(--color-bg-deep)' }}>
            {active && (
              <PhotoImg
                key={active}
                photo={photoForCategory(active)}
                ratio={0.75}
                sizes="(min-width: 1024px) 55vw, 100vw"
                className="ui-xfade absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>

          <div className="flex flex-col p-6 sm:p-9">
            {loading || !course ? (
              <>
                <Skeleton className="h-5 w-28" />
                <Skeleton className="mt-4 h-9 w-4/5" />
                <Skeleton className="mt-3 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-3/4" />
              </>
            ) : (
              <div key={course.id} className="ui-swap flex flex-1 flex-col">
                <p className="t-small t-muted">{course.category}</p>
                <h3 className="mt-2" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 2.6vw, 2.1rem)', fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                  {course.title}
                </h3>
                <p className="mt-3 t-secondary line-clamp-3">{course.description}</p>
                <ul className="mt-6 grid grid-cols-2 gap-3 t-small t-secondary">
                  {course.duration && <li className="flex items-center gap-2"><Clock size={16} aria-hidden /> {formatDuration(course.duration)}</li>}
                  {course.level && <li className="flex items-center gap-2"><BarChart3 size={16} aria-hidden /> {course.level}</li>}
                  {course.instructor && <li className="col-span-2 flex items-center gap-2"><UserRound size={16} aria-hidden /> Taught by {course.instructor}</li>}
                </ul>
                <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-8">
                  <CoursePrice usd={course.price} />
                  <ButtonLink to={`/courses/${course.id}`}>View course</ButtonLink>
                </div>
                {inCategory.length > 1 && (
                  <p className="mt-5 t-small t-muted">
                    {inCategory.length - 1} more {inCategory.length - 1 === 1 ? 'course' : 'courses'} in {course.category}.{' '}
                    <Link to="/courses" className="ui-link">See them all</Link>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default GoalPicker;
