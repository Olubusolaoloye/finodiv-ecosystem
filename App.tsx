import React, { useState, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { UserRole, SystemSettings } from './types';
import { convex } from './services/convex';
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
import { Avatar, Button, Spinner } from './components/ds';
import { Wrench } from 'lucide-react';

const SESSION_KEY = 'finodiv_session';
const WALLET_KEY = 'finodiv_session_wallet';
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

const App: React.FC = () => {
  const [role, setRole] = useState<UserRole>(UserRole.GUEST);
  const [userId, setUserId] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(
    () => localStorage.getItem(WALLET_KEY)
  );
  const [authReady, setAuthReady] = useState(false);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    const stored = localStorage.getItem('sidebar');
    return stored ? stored === 'open' : window.innerWidth >= 1280;
  });
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') !== 'light');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const mainRef = useRef<HTMLElement>(null);

  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    maintenanceMode: false,
    allowSignups: true,
    allowLogins: true,
    siteName: 'FINODIV',
    supportEmail: 'devolufinodiv@gmail.com',
  });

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

  const loadProfile = async (uid: string, email: string | null) => {
    setUserId(uid);
    setAuthEmail(email);
    try {
      let profile = await convex.query(convexApi.profiles.getByUserId, { userId: uid });
      if (!profile) {
        await convex.mutation(convexApi.profiles.upsert, {
          userId: uid,
          name: email?.split('@')[0] || 'User',
          email: email ?? '',
        });
        profile = await convex.query(convexApi.profiles.getByUserId, { userId: uid });
      }
      setRole((profile?.role as UserRole) || UserRole.LEARNER);
      setDisplayName(profile?.name || email?.split('@')[0] || null);
      setAvatarUrl(profile?.avatarUrl || null);
      if (profile?.walletAddress) {
        setWalletAddress(profile.walletAddress);
        localStorage.setItem(WALLET_KEY, profile.walletAddress);
      }
    } catch (e) {
      console.error('loadProfile:', e);
      setRole(UserRole.LEARNER);
      setDisplayName(email?.split('@')[0] || null);
    }
  };

  useEffect(() => {
    const sessionStr = localStorage.getItem(SESSION_KEY);
    if (sessionStr) {
      try {
        const { userId: uid, email } = JSON.parse(sessionStr) as { userId: string; email: string };
        if (uid) {
          loadProfile(uid, email ?? null).finally(() => setAuthReady(true));
          return;
        }
      } catch {
        // corrupted session, fall through to guest
      }
    }
    setAuthReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTheme = () => setIsDarkMode(prev => !prev);

  const refreshProfile = async () => {
    if (!userId) return;
    const profile = await convex.query(convexApi.profiles.getByUserId, { userId });
    if (!profile) return;
    setDisplayName(profile.name);
    setAvatarUrl(profile.avatarUrl || null);
  };

  const handleWalletLogin = async (address: string, _targetRole: UserRole) => {
    setWalletAddress(address);
    localStorage.setItem(WALLET_KEY, address);
    window.location.hash = '#/dashboard';
  };

  const handleLoginSuccess = async (uid: string, email: string) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: uid, email }));
    await loadProfile(uid, email);
    window.location.hash = '#/dashboard';
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(WALLET_KEY);
    setRole(UserRole.GUEST);
    setUserId(null);
    setAuthEmail(null);
    setWalletAddress(null);
    setDisplayName(null);
    setAvatarUrl(null);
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
    setWalletAddress(address);
    localStorage.setItem(WALLET_KEY, address);
    if (userId) {
      try {
        const profile = await convex.query(convexApi.profiles.getByUserId, { userId });
        await convex.mutation(convexApi.profiles.upsert, {
          userId,
          name: profile?.name || displayName || '',
          email: profile?.email || authEmail || '',
          walletAddress: address,
        });
      } catch (e) {
        console.error('handleConnectWallet:', e);
      }
    }
  };

  const effectiveUserId = userId || 'u_demo';
  const isTeacher = role === UserRole.EDUCATOR || role === UserRole.ADMIN;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--color-bg-primary)' }}>
        <Spinner size={26} label="Loading FINODIV" />
      </div>
    );
  }

  if (systemSettings.maintenanceMode && role !== UserRole.ADMIN) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center" style={{ background: 'var(--color-bg-primary)' }}>
        <span className="mb-6 inline-flex h-14 w-14 items-center justify-center" style={{ borderRadius: 999, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
          <Wrench size={24} aria-hidden />
        </span>
        <h1 className="t-h1">FINODIV is down for maintenance</h1>
        <p className="t-lead mt-4" style={{ maxWidth: '40ch' }}>
          We are upgrading the platform. Your courses and progress are safe, and we will be back shortly.
        </p>
        <Button className="mt-8" variant="secondary" onClick={() => window.location.reload()}>Check again</Button>
      </div>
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
                <Route path="/login" element={<Login onWalletLogin={handleWalletLogin} onLoginSuccess={handleLoginSuccess} />} />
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
                      !userId                    ? <Navigate to="/login" /> :
                      role === UserRole.ADMIN    ? <AdminDashboard /> :
                      role === UserRole.EDUCATOR ? <Navigate to="/educator" /> :
                      <Dashboard role={role} />
                    }
                  />

                  <Route path="/admin/courses" element={role === UserRole.ADMIN ? <ManageCourses /> : <Navigate to="/" />} />
                  <Route path="/admin/users" element={role === UserRole.ADMIN ? <ManageUsers /> : <Navigate to="/" />} />
                  <Route
                    path="/admin/settings"
                    element={role === UserRole.ADMIN ? <SystemControl settings={systemSettings} onUpdate={setSystemSettings} /> : <Navigate to="/" />}
                  />

                  <Route path="/career-compass" element={!userId ? <Navigate to="/login" /> : <CareerCompass />} />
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
                  <Route path="/community" element={!userId ? <Navigate to="/login" /> : <Community role={role} />} />
                  <Route
                    path="/settings"
                    element={
                      !userId ? <Navigate to="/login" /> : (
                        <Settings
                          userId={effectiveUserId}
                          role={role}
                          authEmail={authEmail}
                          walletAddress={walletAddress}
                          onBindWallet={handleConnectWallet}
                          onProfileUpdated={refreshProfile}
                          onLogout={logout}
                        />
                      )
                    }
                  />

                  <Route path="/jobs" element={!userId ? <Navigate to="/login" /> : <Jobs role={role} />} />
                  <Route path="/messages" element={<Navigate to="/community" />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/web3academy/privacy" element={<Web3AcademyPrivacy />} />

                  <Route path="/educator" element={!userId ? <Navigate to="/login" /> : (isTeacher ? <EducatorDashboard /> : <Navigate to="/dashboard" />)} />
                  <Route path="/educator/upload" element={!userId ? <Navigate to="/login" /> : (isTeacher ? <CourseUpload /> : <Navigate to="/dashboard" />)} />
                  <Route path="/educator/submissions" element={!userId ? <Navigate to="/login" /> : (isTeacher ? <EducatorDashboard submissionsView /> : <Navigate to="/dashboard" />)} />
                  <Route path="/educator/submissions/:courseId" element={!userId ? <Navigate to="/login" /> : (isTeacher ? <ViewSubmissions /> : <Navigate to="/dashboard" />)} />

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
