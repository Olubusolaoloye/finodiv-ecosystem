import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, UserRound } from 'lucide-react';
import type { Course } from '../../types';
import { Badge, Skeleton } from '../ds';
import { formatNaira, formatUSD, usdToNaira } from '../../lib/format';
import { formatDuration } from '../../lib/useCourses';
import { photoForCategory } from '../../lib/images';
import { PhotoImg } from '../marketing/Media';

export const CoursePrice: React.FC<{ usd: number; size?: 'md' | 'lg' }> = ({ usd, size = 'md' }) =>
  usd > 0 ? (
    <div>
      <p className="num" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size === 'lg' ? 32 : 21, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
        {formatNaira(usdToNaira(usd))}
      </p>
      <p className="num t-caption mt-0.5">About {formatUSD(usd)}</p>
    </div>
  ) : (
    <p style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size === 'lg' ? 32 : 21 }}>Free</p>
  );

const CourseCard: React.FC<{ course: Course }> = ({ course }) => (
  <Link to={`/courses/${course.id}`} className="ui-card ui-card--interactive group flex h-full flex-col overflow-hidden">
    <div className="relative aspect-[16/9] overflow-hidden" style={{ background: 'var(--color-bg-deep)' }}>
      {course.image
        ? <img src={course.image} alt="" loading="lazy" className="ui-zoom absolute inset-0 h-full w-full object-cover" />
        : <PhotoImg photo={photoForCategory(course.category)} ratio={0.5625} sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw" className="ui-zoom absolute inset-0 h-full w-full object-cover" />}
    </div>
    <div className="flex flex-1 flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="t-small t-muted truncate">{course.category}</p>
        {course.level && <Badge>{course.level}</Badge>}
      </div>
      <h3 className="mt-3" style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 650, lineHeight: 1.2, letterSpacing: '-0.015em' }}>
        {course.title}
      </h3>
      <p className="mt-2 t-small t-secondary line-clamp-3">{course.description}</p>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 t-caption">
        {course.duration && (
          <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden /> {formatDuration(course.duration)}</span>
        )}
        {course.instructor && (
          <span className="inline-flex items-center gap-1.5"><UserRound size={14} aria-hidden /> {course.instructor}</span>
        )}
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-6">
        <CoursePrice usd={course.price} />
        <span className="ui-link t-small" style={{ textDecorationColor: 'transparent' }}>View course</span>
      </div>
    </div>
  </Link>
);

export const CourseCardSkeleton: React.FC = () => (
  <div className="ui-card flex flex-col overflow-hidden">
    <Skeleton className="aspect-[16/9] w-full" style={{ borderRadius: 0 }} />
    <div className="p-6">
    <Skeleton className="h-4 w-24" />
    <Skeleton className="mt-4 h-6 w-4/5" />
    <Skeleton className="mt-2 h-6 w-3/5" />
    <Skeleton className="mt-4 h-4 w-full" />
    <Skeleton className="mt-2 h-4 w-11/12" />
    <Skeleton className="mt-8 h-7 w-32" />
    </div>
  </div>
);

export default CourseCard;
