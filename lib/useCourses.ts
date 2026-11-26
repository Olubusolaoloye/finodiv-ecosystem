import { useEffect, useState } from 'react';
import { api } from '../services/backend';
import type { Course } from '../types';

export function useCourses() {
  const [courses, setCourses] = useState<Course[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.getCourses()
      .then(list => { if (alive) setCourses(list); })
      .catch(() => { if (alive) setCourses([]); });
    return () => { alive = false; };
  }, []);

  return { courses: courses ?? [], loading: courses === null };
}

export const formatDuration = (duration?: string) => {
  if (!duration) return '';
  const hours = /^(\d+(?:\.\d+)?)\s*h$/i.exec(duration.trim());
  if (hours) return `${hours[1]} ${hours[1] === '1' ? 'hour' : 'hours'}`;
  return duration;
};
