import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useQuery } from 'convex/react';
import type { LucideIcon } from 'lucide-react';
import {
  Award, BookOpen, Briefcase, ClipboardCheck, ClipboardList, Compass, GraduationCap, LayoutDashboard, LogOut,
  MessagesSquare, Moon, PanelLeftClose, PanelLeftOpen, Settings, ShieldCheck, SlidersHorizontal, Sun, Upload, Users,
} from 'lucide-react';
import { api } from '../convex/_generated/api';
import { sessionToken } from '../services/session';
import { UserRole } from '../types';
import Logo, { Wordmark } from './Logo';
import ErrorBoundary from './ErrorBoundary';
import { Avatar, IconButton } from './ds';

interface SidebarProps {
  role: UserRole;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  onLogout: () => void;
  displayName?: string | null;
  authEmail?: string | null;
  userId?: string | null;
  avatarUrl?: string | null;
  isDarkMode?: boolean;
  onToggleTheme: () => void;
}

interface NavItem { icon: LucideIcon; label: string; short: string; path: string; end?: boolean }

const CHATS = '/community';
const REVIEWS = '/admin/reviews';

const NAV: Record<'learner' | 'employer' | 'educator' | 'admin', NavItem[]> = {
  learner: [
    { icon: LayoutDashboard, label: 'Dashboard', short: 'Home', path: '/dashboard' },
    { icon: BookOpen, label: 'Courses', short: 'Courses', path: '/courses' },
    { icon: MessagesSquare, label: 'Chats', short: 'Chats', path: CHATS },
    { icon: Briefcase, label: 'Jobs', short: 'Jobs', path: '/jobs' },
    { icon: ClipboardList, label: 'Projects', short: 'Projects', path: '/submit-project' },
    { icon: Award, label: 'Certificates', short: 'Certificates', path: '/certificates' },
    { icon: Compass, label: 'Career Compass', short: 'Compass', path: '/career-compass' },
  ],
  employer: [
    { icon: LayoutDashboard, label: 'Overview', short: 'Home', path: '/dashboard' },
    { icon: Users, label: 'Find talent', short: 'Talent', path: '/talent' },
    { icon: Briefcase, label: 'Jobs', short: 'Jobs', path: '/jobs' },
    { icon: MessagesSquare, label: 'Chats', short: 'Chats', path: CHATS },
    { icon: ShieldCheck, label: 'Company verification', short: 'Verify', path: '/verification' },
  ],
  educator: [
    { icon: GraduationCap, label: 'Teaching', short: 'Teaching', path: '/educator', end: true },
    { icon: ClipboardList, label: 'Grading', short: 'Grading', path: '/educator/submissions' },
    { icon: MessagesSquare, label: 'Chats', short: 'Chats', path: CHATS },
    { icon: Upload, label: 'New course', short: 'New', path: '/educator/upload' },
    { icon: BookOpen, label: 'Course catalog', short: 'Courses', path: '/courses' },
  ],
  admin: [
    { icon: LayoutDashboard, label: 'Overview', short: 'Home', path: '/dashboard' },
    { icon: ClipboardCheck, label: 'Reviews', short: 'Reviews', path: REVIEWS },
    { icon: BookOpen, label: 'Courses', short: 'Courses', path: '/admin/courses' },
    { icon: Users, label: 'Users', short: 'Users', path: '/admin/users' },
    { icon: SlidersHorizontal, label: 'Platform settings', short: 'Settings', path: '/admin/settings' },
  ],
};

const ROLE_LABEL: Partial<Record<UserRole, string>> = {
  [UserRole.LEARNER]: 'Learner',
  [UserRole.EMPLOYER]: 'Employer',
  [UserRole.EDUCATOR]: 'Educator',
  [UserRole.ADMIN]: 'Admin',
  [UserRole.MOD]: 'Moderator',
};

export const navFor = (role: UserRole) =>
  role === UserRole.ADMIN ? NAV.admin :
  role === UserRole.EMPLOYER ? NAV.employer :
  role === UserRole.EDUCATOR ? NAV.educator :
  NAV.learner;

const Sidebar: React.FC<SidebarProps> = ({
  role, isOpen, setIsOpen, onLogout, displayName, authEmail, userId, avatarUrl, isDarkMode, onToggleTheme,
}) => {
  const links = navFor(role);
  const name = displayName || authEmail?.split('@')[0] || 'Your account';
  const ThemeIcon = isDarkMode ? Sun : Moon;

  return (
    <>
      <aside
        aria-label="App navigation"
        className="hidden shrink-0 flex-col md:flex"
        style={{
          width: isOpen ? 248 : 72,
          background: 'var(--color-bg-card)',
          borderRight: '1px solid var(--color-border)',
          transition: 'width 0.2s ease',
        }}
      >
        <div className="flex h-16 shrink-0 items-center px-3" style={{ justifyContent: isOpen ? 'space-between' : 'center' }}>
          {isOpen ? (
            <Link to="/dashboard" aria-label="FINODIV dashboard" className="rounded-lg pl-1.5"><Wordmark size={28} /></Link>
          ) : (
            <Link to="/dashboard" aria-label="FINODIV dashboard" className="rounded-lg"><Logo size={30} /></Link>
          )}
          {isOpen && <IconButton icon={PanelLeftClose} label="Collapse sidebar" onClick={() => setIsOpen(false)} />}
        </div>

        {!isOpen && (
          <div className="flex justify-center pb-2">
            <IconButton icon={PanelLeftOpen} label="Expand sidebar" onClick={() => setIsOpen(true)} />
          </div>
        )}

        <nav className="custom-scrollbar flex flex-1 flex-col gap-1 overflow-y-auto px-3 pt-2">
          {links.map(link => (
            <NavLink
              key={link.path}
              to={link.path}
              end={link.end}
              className="ui-sidelink"
              title={isOpen ? undefined : link.label}
              style={isOpen ? undefined : { justifyContent: 'center', padding: 0 }}
            >
              <span className="ui-icon-slot">
                <link.icon aria-hidden />
                {!isOpen && <Unread userId={userId} path={link.path} variant="dot" />}
              </span>
              {isOpen ? <span className="min-w-0 flex-1 truncate">{link.label}</span> : <span className="visually-hidden">{link.label}</span>}
              {isOpen && <Unread userId={userId} path={link.path} variant="count" />}
            </NavLink>
          ))}
        </nav>

        <div className="flex flex-col gap-1 px-3 pb-3 pt-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <button
            type="button"
            onClick={onToggleTheme}
            className="ui-sidelink"
            title={isOpen ? undefined : isDarkMode ? 'Use light theme' : 'Use dark theme'}
            style={isOpen ? undefined : { justifyContent: 'center', padding: 0 }}
          >
            <ThemeIcon aria-hidden />
            {isOpen ? <span>{isDarkMode ? 'Light theme' : 'Dark theme'}</span> : <span className="visually-hidden">{isDarkMode ? 'Use light theme' : 'Use dark theme'}</span>}
          </button>
          <NavLink
            to="/settings"
            className="ui-sidelink"
            title={isOpen ? undefined : 'Settings'}
            style={isOpen ? undefined : { justifyContent: 'center', padding: 0 }}
          >
            <Settings aria-hidden />
            {isOpen ? <span>Settings</span> : <span className="visually-hidden">Settings</span>}
          </NavLink>

          <div className="mt-2 flex items-center gap-2.5 rounded-xl px-1.5 py-1.5" style={{ justifyContent: isOpen ? 'flex-start' : 'center' }}>
            <Link to="/profile/current" aria-label="View your profile" className="shrink-0 rounded-full">
              <Avatar name={name} src={avatarUrl} size={34} />
            </Link>
            {isOpen && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate" style={{ fontSize: 14, fontWeight: 600 }}>{name}</p>
                  <p className="truncate t-caption">{ROLE_LABEL[role] ?? 'Member'}</p>
                </div>
                <IconButton icon={LogOut} label="Log out" onClick={onLogout} />
              </>
            )}
          </div>
          {!isOpen && (
            <div className="flex justify-center">
              <IconButton icon={LogOut} label="Log out" onClick={onLogout} />
            </div>
          )}
        </div>
      </aside>

      <nav
        aria-label="App navigation"
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-50"
        style={{
          background: 'var(--color-bg-card)',
          borderTop: '1px solid var(--color-border)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {links.slice(0, 4).map(link => (
          <NavLink key={link.path} to={link.path} end={link.end} className="ui-tabbar-link">
            <span className="ui-icon-slot">
              <link.icon aria-hidden />
              <Unread userId={userId} path={link.path} variant="dot" />
            </span>
            <span>{link.short}</span>
          </NavLink>
        ))}
        <NavLink to="/settings" className="ui-tabbar-link">
          <Avatar name={name} src={avatarUrl} size={24} />
          <span>Profile</span>
        </NavLink>
      </nav>
    </>
  );
};

const CountBadge: React.FC<{ count: number; label: string; variant: 'dot' | 'count' }> = ({ count, label, variant }) => {
  if (count <= 0) return null;
  return variant === 'dot'
    ? <span className="ui-count-dot" role="status" aria-label={label} />
    : <span className="ui-count" role="status" aria-label={label}>{count > 99 ? '99+' : count}</span>;
};

const UnreadCount: React.FC<{ token: string; variant: 'dot' | 'count' }> = ({ token, variant }) => {
  const unread = useQuery(api.messages.unreadTotal, { sessionToken: token }) ?? 0;
  return <CountBadge count={unread} label={`${unread} unread message${unread === 1 ? '' : 's'}`} variant={variant} />;
};

const ReviewCount: React.FC<{ token: string; variant: 'dot' | 'count' }> = ({ token, variant }) => {
  const waiting = useQuery(api.reviews.pendingCount, { sessionToken: token }) ?? 0;
  return <CountBadge count={waiting} label={`${waiting} waiting for review`} variant={variant} />;
};

// Badges are decorative: if a query fails, hide the badge rather than take down the layout.
const Unread: React.FC<{ userId?: string | null; path: string; variant: 'dot' | 'count' }> = ({ userId, path, variant }) => {
  const token = sessionToken();
  if (!userId || !token || (path !== CHATS && path !== REVIEWS)) return null;
  return (
    <ErrorBoundary fallback={null}>
      {path === CHATS ? <UnreadCount token={token} variant={variant} /> : <ReviewCount token={token} variant={variant} />}
    </ErrorBoundary>
  );
};

export default Sidebar;
