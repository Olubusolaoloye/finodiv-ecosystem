import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Users } from 'lucide-react';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import { Avatar, Badge, ButtonLink, Card, EmptyState, Input, PageHeader, Select, Skeleton } from '../components/ds';
import { levelFromXp, plural } from '../lib/format';

interface Learner { userId: string; name: string; bio?: string; xp: number; badge?: string; avatarUrl?: string }

const TalentSearch: React.FC = () => {
  const [learners, setLearners] = useState<Learner[] | null>(null);
  const [query, setQuery] = useState('');
  const [minLevel, setMinLevel] = useState(0);

  useEffect(() => {
    convex.query(convexApi.profiles.getLeaderboard, { limit: 100 })
      // The server only returns active accounts here.
      .then(rows => setLearners(rows.filter(r => r.role === 'LEARNER').map(r => ({
        userId: r.userId, name: r.name, bio: r.bio, xp: r.xp, badge: r.badge, avatarUrl: r.avatarUrl,
      }))))
      .catch(() => setLearners([]));
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (learners ?? []).filter(l =>
      levelFromXp(l.xp).level >= minLevel &&
      (!q || l.name.toLowerCase().includes(q) || (l.bio ?? '').toLowerCase().includes(q) || (l.badge ?? '').toLowerCase().includes(q)),
    );
  }, [learners, query, minLevel]);

  return (
    <div className="ui-page">
      <PageHeader
        title="Find talent"
        description="Learners ranked by the XP they have earned on FINODIV. Open a profile to see their courses and certificates."
        actions={<ButtonLink to="/jobs" state={{ post: true }} icon={Plus}>Post a role</ButtonLink>}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="talent-search" className="visually-hidden">Search learners</label>
          <Input id="talent-search" icon={Search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or what they do" />
        </div>
        <div>
          <label htmlFor="talent-level" className="visually-hidden">Minimum level</label>
          <Select id="talent-level" value={minLevel} onChange={e => setMinLevel(Number(e.target.value))} className="sm:w-48">
            <option value={0}>Any level</option>
            <option value={2}>Level 2 and up</option>
            <option value={3}>Level 3 and up</option>
            <option value={5}>Level 5 and up</option>
          </Select>
        </div>
      </div>

      <p className="mt-6 t-small t-muted" aria-live="polite">{learners === null ? 'Loading learners' : plural(results.length, 'learner')}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {learners === null && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-44" style={{ borderRadius: 'var(--radius-lg)' }} />)}
        {results.map((l, i) => {
          const { level } = levelFromXp(l.xp);
          return (
            <Link key={l.userId} to={`/profile/${l.userId}`} className="ui-card ui-card--interactive flex flex-col p-5">
              <div className="flex items-start gap-3">
                <Avatar name={l.name} src={l.avatarUrl || null} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate" style={{ fontWeight: 600, fontSize: 16 }}>{l.name}</p>
                  <p className="num t-caption">Level {level}, {l.xp.toLocaleString('en-GB')} XP</p>
                </div>
                {i < 3 && !query && minLevel === 0 && <Badge tone="accent">Top {i + 1}</Badge>}
              </div>
              <p className="mt-4 t-small t-secondary line-clamp-3">{l.bio || 'No bio yet.'}</p>
              {l.badge && <div className="mt-4"><Badge tone="success">{l.badge}</Badge></div>}
              <span className="ui-link mt-auto pt-5 t-small">View profile</span>
            </Link>
          );
        })}
      </div>

      {learners !== null && results.length === 0 && (
        <EmptyState
          icon={Users}
          title={learners.length ? 'No learners match those filters' : 'No learner profiles yet'}
          description={learners.length ? 'Try a broader search or a lower level.' : 'Learners appear here as they join FINODIV and earn XP.'}
        />
      )}

      <Card className="mt-10 flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="t-small t-secondary">Want learners to come to you? Post a role and they can apply with their profile.</p>
        <ButtonLink to="/jobs" state={{ post: true }} size="sm" variant="secondary">Post a role</ButtonLink>
      </Card>
    </div>
  );
};

export default TalentSearch;
