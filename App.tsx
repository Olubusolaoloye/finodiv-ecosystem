import React, { useState, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { Megaphone, Wrench, X } from 'lucide-react';
import { UserRole } from './types';
import { convex } from './services/convex';
import { clearSession, getSession, saveSession } from './services/session';
import type { Session } from './services/session';
import { api as convexApi } from './convex/_generated/api';

import LandingPage from './views/LandingPage';
import Dashboard from './views/Dashboard';
import AdminDashboard from './views/AdminDashboard';
import CourseList from './views/CourseList';
import CourseDetail from './views/CourseDetail';
import LearningPlayer from './views/LearningPlayer';
import TalentSearch from './views/TalentSearch';
import Profile from './views/Profile';
import Checkout from './views/Checkout';
import Login from './views/Login';
import CompanyVerification from './views/CompanyVerification';
import ProjectSubmission from './views/ProjectSubmission';
import Certificates from './views/Certificates';
import Community from './views/Community';
import CareerCompass from './views/CareerCompass';
import Settings from './views/Settings';
import ManageCourses from './views/admin/ManageCourses';
import Reviews from './views/admin/Reviews';
import ManageUsers from './views/admin/ManageUsers';
import SystemControl from './views/admin/SystemControl';
import Jobs from './views/Jobs';
import ResetPassword from './views/ResetPassword';
import Web3AcademyPrivacy from './views/Web3AcademyPrivacy';
import EducatorDashboard from './views/educator/EducatorDashboard';
import CourseUpload from './views/educator/CourseUpload';
import ViewSubmissions from './views/educator/ViewSubmissions';

import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Footer from './components/marketing/Footer';
import { PageErrorBoundary } from './components/ErrorBoundary';
import { Wordmark } from './components/Logo';
import { Avatar, Button, IconButton, Spinner } from './components/ds';

const WALLET_KEY = 'finodiv_session_wallet';
const ANNOUNCEMENT_KEY = 'finodiv_dismissed_announcement';
const MOBILE_QUERY = '(max-width: 767px)';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const ScrollReset: React.FC<{ target?: React.RefObject<HTMLElement | null> }> = ({ target }) => {
  const { pathname, state } = useLocation();
  useEffect(() => {
    if ((state as { scrollTo?: string } | null)?.scrollTo) return;
    if (target?.current) target.current.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
};

const FullScreen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center" style={{ background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)' }}>
    {children}
  </div>
);

const MaintenanceScreen: React.FC = () => (
  <FullScreen>
    <span className="mb-6 inline-flex h-14 w-14 items-center justify-center" style={{ borderRadius: 999, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
      <Wrench size={24} aria-hidden />
    </span>
    <h1 className="t-h1">FINODIV is down for maintenance</h1>
    <p className="t-lead mt-4" style={{ maxWidth: '40ch' }}>
      We are upgrading the platform. Your courses and progress are safe, and we will be back shortly.
    </p>
    <Button className="mt-8" variant="secondary" onClick={() => window.location.reload()}>Check again</Button>
    <Link to="/login" className="ui-link mt-6 t-small">Team log in</Link>
  </FullScreen>
);

const AnnouncementBar: React.FC<{ text: string }> = ({ text }) => {
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(ANNOUNCEMENT_KEY) === text; } catch { return false; }
  });
  if (dismissed) return null;
  const dismiss = () => {
    try { localStorage.setItem(ANNOUNCEMENT_KEY, text); } catch { /* storage can be blocked */ }
    setDismissed(true);
  };
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 px-4 py-2 sm:px-6" style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent-ink)', borderBottom: '1px solid var(--color-border)' }}>
      <Megaphone size={16} aria-hidden className="shrink-0" />
      <p className="min-w-0 flex-1 t-small" style={{ fontWeight: 500 }}>{text}</p>
      <IconButton icon={X} label="Dismiss announcement" onClick={dismiss} style={{ width: 32, height: 32, color: 'inherit' }} />
    </div>
  );
};

const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(() => getSession());
  const [localWallet, setLocalWallet] = useState<string | null>(() => localStorage.getItem(WALLET_KEY));

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    const stored = localStorage.getItem('sidebar');
    return stored ? stored === 'open' : window.innerWidth >= 1280;
  });
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') !== 'light');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const mainRef = useRef<HTMLElement>(null);

  const token = session?.token ?? null;
  // The server decides who is signed in. `me` is null once a session expires,
  // is logged out elsewhere, or the account is suspended.
  const me = useQuery(convexApi.profiles.me, token ? { sessionToken: token } : 'skip');
  const settings = useQuery(convexApi.settings.get);

  useEffect(() => {
    // Drop sessions saved before tokens existed, and any the server no longer recognises.
    if (!token) clearSession();
    else if (me === null) {
      clearSession();
      setSession(null);
    }
  }, [token, me]);

  const signedIn = !!token && !!me;
  const role = signedIn ? (me.role as UserRole) : UserRole.GUEST;
  const userId = signedIn ? me.userId : null;
  const authEmail = signedIn ? me.email : null;
  const displayName = signedIn ? me.name : null;
  const avatarUrl = signedIn ? me.avatarUrl ?? null : null;
  const walletAddress = (signedIn ? me.walletAddress : null) ?? localWallet;
  const ready = settings !== undefined && (!token || me !== undefined);

  // Signed-in users on mobile follow the OS theme; everyone else uses the saved toggle.
  const followSystemTheme = isMobile && role !== UserRole.GUEST;
  const effectiveDark = followSystemTheme ? systemDark : isDarkMode;

  useEffect(() => {
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', effectiveDark);
  }, [effectiveDark]);

  useEffect(() => {
    const mobileMq = window.matchMedia(MOBILE_QUERY);
    const darkMq = window.matchMedia(DARK_QUERY);
    const onMobile = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    const onDark = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mobileMq.addEventListener('change', onMobile);
    darkMq.addEventListener('change', onDark);
    return () => {
      mobileMq.removeEventListener('change', onMobile);
      darkMq.removeEventListener('change', onDark);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('sidebar', isSidebarOpen ? 'open' : 'closed');
  }, [isSidebarOpen]);

  const toggleTheme = () => setIsDarkMode(prev => !prev);

  const handleLoginSuccess = async (uid: string, email: string, sessionToken: string) => {
    const next = { userId: uid, email, token: sessionToken };
    saveSession(next);
    setSession(next);
    window.location.hash = '#/dashboard';
  };

  const logout = () => {
    if (token) convex.mutation(convexApi.sessions.signOut, { sessionToken: token }).catch(() => {});
    clearSession();
    localStorage.removeItem(WALLET_KEY);
    setSession(null);
    setLocalWallet(null);
    window.location.hash = '#/';
  };

  const handleConnectWallet = async () => {
    let address: string;
    if (typeof (window as any).ethereum !== 'undefined') {
      try {
        const accounts = await (window as any).ethereum.request({ method: 'eth_requestAccounts' });
        address = accounts[0];
      } catch { return; }
    } else {
      address = '0x71C24961234567890ABCDEF12345678901234567';
    }
    setLocalWallet(address);
    localStorage.setItem(WALLET_KEY, address);
    if (token) {
      try {
        await convex.mutation(convexApi.profiles.setWallet, { sessionToken: token, walletAddress: address });
      } catch (e) {
        console.error('handleConnectWallet:', e);
      }
    }
  };

  const effectiveUserId = userId || 'u_demo';
  const isTeacher = role === UserRole.EDUCATOR || role === UserRole.ADMIN;

  if (!ready) {
    return (
      <FullScreen>
        <Spinner size={26} label="Loading FINODIV" />
      </FullScreen>
    );
  }

  if (settings?.maintenanceMode && role !== UserRole.ADMIN) {
    return (
      <HashRouter>
        <Routes>
          <Route path="/login" element={<div style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}><Login onLoginSuccess={handleLoginSuccess} /></div>} />
          <Route path="*" element={<MaintenanceScreen />} />
        </Routes>
      </HashRouter>
    );
  }

  const isGuest = role === UserRole.GUEST;

  return (
    <HashRouter>
      {isGuest ? (
        <div className="flex min-h-screen flex-col" style={{ background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)' }}>
          <ScrollReset />
          <Navbar isDarkMode={isDarkMode} onToggleTheme={toggleTheme} />
          <main className="flex-1">
            <PageErrorBoundary>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<Login onLoginSuccess={handleLoginSuccess} />} />
                <Route path="/join" element={<Navigate to="/login" />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/web3academy/privacy" element={<Web3AcademyPrivacy />} />
                <Route path="/courses" element={<CourseList />} />
                <Route path="/courses/:id" element={<CourseDetail />} />
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </PageErrorBoundary>
          </main>
          <Footer />
        </div>
      ) : (
        <div className="flex" style={{ height: '100dvh', overflow: 'hidden', color: 'var(--color-text-primary)', background: 'var(--color-app-bg)' }}>
          <Sidebar
            role={role}
            isOpen={isSidebarOpen}
            setIsOpen={setIsSidebarOpen}
            onLogout={logout}
            displayName={displayName}
            authEmail={authEmail}
            userId={userId}
            avatarUrl={avatarUrl}
            isDarkMode={effectiveDark}
            onToggleTheme={toggleTheme}
          />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <header
              className="flex shrink-0 items-center justify-between gap-3 px-4 md:hidden"
              style={{ height: 56, background: 'var(--color-bg-card)', borderBottom: '1px solid var(--color-border)' }}
            >
              <Link to="/dashboard" aria-label="FINODIV dashboard" className="rounded-lg"><Wordmark size={26} /></Link>
              <Link to="/settings" aria-label="Account settings" className="rounded-full">
                <Avatar name={displayName || authEmail} src={avatarUrl} size={32} />
              </Link>
            </header>

            {settings?.announcement && <AnnouncementBar text={settings.announcement} />}

            <main ref={mainRef} className="custom-scrollbar auth-main-content flex-1 overflow-y-auto">
              <ScrollReset target={mainRef} />
              <PageErrorBoundary>
                <Routes>
                  <Route path="/" element={<Navigate to="/dashboard" />} />
                  <Route path="/login" element={<Navigate to="/dashboard" />} />
                  <Route path="/join" element={<Navigate to="/dashboard" />} />

                  <Route
                    path="/dashboard"
                    element={
                      role === UserRole.ADMIN    ? <AdminDashboard /> :
                      role === UserRole.EDUCATOR ? <Navigate to="/educator" /> :
                      <Dashboard role={role} />
                    }
                  />

                  <Route path="/admin/reviews" element={role === UserRole.ADMIN ? <Reviews /> : <Navigate to="/" />} />
                  <Route path="/admin/courses" element={role === UserRole.ADMIN ? <ManageCourses /> : <Navigate to="/" />} />
                  <Route path="/admin/users" element={role === UserRole.ADMIN ? <ManageUsers /> : <Navigate to="/" />} />
                  <Route path="/admin/settings" element={role === UserRole.ADMIN ? <SystemControl /> : <Navigate to="/" />} />

                  <Route path="/career-compass" element={<CareerCompass />} />
                  <Route path="/courses" element={<CourseList />} />
                  <Route path="/courses/:id" element={<CourseDetail />} />
                  <Route path="/learning/:id" element={<LearningPlayer />} />
                  <Route path="/talent" element={<TalentSearch />} />
                  <Route path="/profile/:id" element={<Profile currentSessionRole={role} />} />
                  <Route
                    path="/checkout"
                    element={<Checkout userId={effectiveUserId} userEmail={authEmail || 'user@example.com'} walletAddress={walletAddress} />}
                  />
                  <Route path="/verification" element={<CompanyVerification />} />
                  <Route path="/submit-project" element={<ProjectSubmission />} />
                  <Route path="/certificates" element={<Certificates userId={effectiveUserId} walletAddress={walletAddress} />} />
                  <Route path="/community" element={<Community role={role} />} />
                  <Route
                    path="/settings"
                    element={
                      <Settings
                        userId={effectiveUserId}
                        role={role}
                        authEmail={authEmail}
                        walletAddress={walletAddress}
                        onBindWallet={handleConnectWallet}
                        onLogout={logout}
                      />
                    }
                  />

                  <Route path="/jobs" element={<Jobs role={role} />} />
                  <Route path="/messages" element={<Navigate to="/community" />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/web3academy/privacy" element={<Web3AcademyPrivacy />} />

                  <Route path="/educator" element={isTeacher ? <EducatorDashboard role={role} /> : <Navigate to="/dashboard" />} />
                  <Route path="/educator/upload" element={isTeacher ? <CourseUpload role={role} /> : <Navigate to="/dashboard" />} />
                  <Route path="/educator/submissions" element={isTeacher ? <EducatorDashboard submissionsView role={role} /> : <Navigate to="/dashboard" />} />
                  <Route path="/educator/submissions/:courseId" element={isTeacher ? <ViewSubmissions /> : <Navigate to="/dashboard" />} />

                  <Route path="*" element={<Navigate to="/" />} />
                </Routes>
              </PageErrorBoundary>
            </main>
          </div>
        </div>
      )}
    </HashRouter>
  );
};

export default App;
