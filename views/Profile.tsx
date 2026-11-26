import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Award, BookOpen, ExternalLink, Github, Globe, Linkedin, MessagesSquare, Pencil, Send, Twitter, UserRound } from 'lucide-react';
import { TALENTS } from '../constants';
import { UserRole } from '../types';
import { getSession } from '../services/session';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import { api } from '../services/backend';
import { Avatar, Badge, ButtonLink, Card, EmptyState, PageLoader, Progress, SectionHeader, Stat } from '../components/ds';
import { formatDate, levelFromXp } from '../lib/format';

interface ProfileProps { currentSessionRole?: UserRole }

type SocialKey = 'twitter' | 'linkedin' | 'github' | 'telegram' | 'website';
type Socials = Partial<Record<SocialKey, string>>;

interface ProfileData {
  userId?: string;
  name: string;
  bio: string;
  role: string;
  avatarUrl: string;
  xp: number;
  joined?: number;
  courses: Array<{ courseId: string; title: string; progress: number }>;
  certificates: Array<{ id: string; title: string; txHash?: string; issuedAt?: string }>;
  skills?: string[];
  title?: string;
  socials: Socials;
}

const ROLE_LABEL: Record<string, string> = {
  LEARNER: 'Learner', EMPLOYER: 'Employer', EDUCATOR: 'Educator', ADMIN: 'Admin', MOD: 'Moderator',
};

const SOCIAL_BASE: Record<SocialKey, string> = {
  twitter: 'https://x.com/',
  linkedin: 'https://www.linkedin.com/in/',
  github: 'https://github.com/',
  telegram: 'https://t.me/',
  website: 'https://',
};

const SOCIALS: Array<{ key: SocialKey; icon: LucideIcon; label: string }> = [
  { key: 'linkedin', icon: Linkedin, label: 'LinkedIn' },
  { key: 'twitter', icon: Twitter, label: 'X' },
  { key: 'github', icon: Github, label: 'GitHub' },
  { key: 'telegram', icon: Send, label: 'Telegram' },
  { key: 'website', icon: Globe, label: 'Website' },
];

// Only ever produce http(s) links; anything else is treated as a handle.
function socialHref(key: SocialKey, raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (key === 'website' || /^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(value)) {
    return /^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(value) ? `https://${value}` : null;
  }
  return SOCIAL_BASE[key] + encodeURIComponent(value.replace(/^@/, ''));
}

const isUUID = (s?: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s ?? '');

const Profile: React.FC<ProfileProps> = ({ currentSessionRole }) => {
  const { id = 'current' } = useParams();
  const session = getSession();
  const own = id === 'current' || id === session?.userId;
  const userId = id === 'current' ? session?.userId : id;
  const [data, setData] = useState<ProfileData | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    if (!userId) { setData(null); return; }

    if (!isUUID(userId)) {
      const talent = TALENTS.find(t => t.id === userId);
      setData(talent ? {
        name: talent.name, bio: talent.bio, role: 'LEARNER', avatarUrl: '', xp: 0,
        courses: [], certificates: [], skills: talent.skills, title: talent.title, socials: {},
      } : null);
      return;
    }

    (async () => {
      const [profile, enrollments, certificates] = await Promise.all([
        convex.query(convexApi.profiles.getByUserId, { userId }).catch(() => null),
        api.getEnrollments(userId),
        api.getCertificates(userId),
      ]);
      if (!alive) return;
      if (!profile) { setData(null); return; }
      const titleFor = (courseId: string) => enrollments.find(e => e.courseId === courseId)?.course?.title ?? 'Course';
      setData({
        userId,
        name: profile.name,
        bio: profile.bio ?? '',
        title: profile.title,
        socials: profile.socials ?? {},
        role: own && currentSessionRole ? currentSessionRole : profile.role,
        avatarUrl: profile.avatarUrl ?? '',
        xp: profile.xp ?? 0,
        joined: profile._creationTime,
        courses: enrollments.map(e => ({ courseId: e.courseId, title: e.course?.title ?? 'Course', progress: e.progress })),
        certificates: certificates.filter(c => c.status === 'minted').map(c => ({ id: c.id, title: titleFor(c.courseId), txHash: c.txHash, issuedAt: c.issuedAt })),
      });
    })();
    return () => { alive = false; };
  }, [userId, own, currentSessionRole]);

  if (data === undefined) return <PageLoader label="Loading profile" />;

  if (data === null) {
    return (
      <div className="ui-page">
        <EmptyState icon={UserRound} title="We could not find that profile" description="The link may be wrong, or the account may have been removed." action={<ButtonLink to="/dashboard" variant="secondary">Back to dashboard</ButtonLink>} />
      </div>
    );
  }

  const { level, pct, toNext } = levelFromXp(data.xp);
  const completed = data.courses.filter(c => c.progress >= 100);
  const links = SOCIALS
    .map(s => ({ ...s, href: socialHref(s.key, data.socials[s.key] ?? '') }))
    .filter((s): s is typeof s & { href: string } => !!s.href);
  const canMessage = !own && !!session && !!data.userId;

  return (
    <div className="ui-page">
      <Card className="p-6 sm:p-8" style={{ borderRadius: 'var(--radius-xl)' }}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <Avatar name={data.name} src={data.avatarUrl || null} size={88} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="t-title">{data.name}</h1>
              <Badge tone="accent">{ROLE_LABEL[data.role] ?? 'Member'}</Badge>
            </div>
            {data.title && <p className="mt-1 t-secondary">{data.title}</p>}
            {data.bio ? (
              <p className="mt-3 t-secondary" style={{ maxWidth: '64ch', whiteSpace: 'pre-line' }}>{data.bio}</p>
            ) : own ? (
              <p className="mt-3 t-small t-muted">Add a short bio so employers know what you are working towards.</p>
            ) : null}
            {data.joined && <p className="mt-3 t-caption">Member since {formatDate(data.joined)}</p>}
            {data.skills && data.skills.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">{data.skills.map(s => <Badge key={s}>{s}</Badge>)}</div>
            )}
            {links.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-1" aria-label="Links">
                {links.map(({ key, icon: Icon, label, href }) => (
                  <li key={key}>
                    <a href={href} target="_blank" rel="noopener noreferrer" className="ui-iconbtn" aria-label={`${data.name} on ${label}`} title={label}>
                      <Icon aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {own ? (
            <ButtonLink to="/settings" variant="secondary" icon={Pencil}>Edit profile</ButtonLink>
          ) : canMessage ? (
            <ButtonLink to={`/community?with=${encodeURIComponent(data.userId!)}`} icon={MessagesSquare}>Message</ButtonLink>
          ) : null}
        </div>
      </Card>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Level" value={level} hint={`${toNext} XP to the next level`} />
        <Stat label="XP earned" value={data.xp.toLocaleString('en-GB')} />
        <Stat label="Courses completed" value={completed.length} />
        <Stat label="Certificates" value={data.certificates.length} />
      </div>
      <Progress value={pct} label="Progress to the next level" className="mt-4" />

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="profile-courses">
          <SectionHeader title={<span id="profile-courses">Courses</span>} />
          {data.courses.length ? (
            <Card>
              <ul>
                {data.courses.map((c, i) => (
                  <li key={c.courseId} className="flex items-center gap-4 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <BookOpen size={18} aria-hidden style={{ color: 'var(--color-text-muted)' }} />
                    <span className="min-w-0 flex-1 truncate" style={{ fontWeight: 500 }}>{c.title}</span>
                    {c.progress >= 100 ? <Badge tone="success">Completed</Badge> : <span className="num t-small t-muted">{c.progress}%</span>}
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <p className="t-small t-muted">{own ? 'Courses you enrol on will show here.' : 'No courses yet.'}</p>
          )}
        </section>

        <section aria-labelledby="profile-certs">
          <SectionHeader title={<span id="profile-certs">Certificates</span>} />
          {data.certificates.length ? (
            <Card>
              <ul>
                {data.certificates.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-4 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                    <Award size={18} aria-hidden style={{ color: 'var(--color-accent)' }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate" style={{ fontWeight: 500 }}>{c.title}</span>
                      {c.issuedAt && <span className="block t-caption">Issued {formatDate(c.issuedAt)}</span>}
                    </span>
                    {c.txHash && (
                      <a href={`https://bscscan.com/tx/${c.txHash}`} target="_blank" rel="noopener noreferrer" className="ui-link inline-flex items-center gap-1 t-small">
                        Verify <ExternalLink size={13} aria-hidden />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <p className="t-small t-muted">{own ? 'Certificates you claim will show here.' : 'No certificates yet.'}</p>
          )}
        </section>
      </div>
    </div>
  );
};

export default Profile;
