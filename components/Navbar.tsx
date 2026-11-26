import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { Wordmark } from './Logo';
import { ButtonLink, IconButton } from './ds';
import { scrollToSection } from '../lib/site';

interface NavbarProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const SECTION_LINKS = [
  { label: 'How it works', section: 'how-it-works' },
  { label: 'For employers', section: 'employers' },
  { label: 'Mobile app', section: 'app' },
];

const Navbar: React.FC<NavbarProps> = ({ isDarkMode, onToggleTheme }) => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const goToSection = (id: string) => {
    setOpen(false);
    if (location.pathname === '/') scrollToSection(id);
    else navigate('/', { state: { scrollTo: id } });
  };

  const ThemeIcon = isDarkMode ? Sun : Moon;

  return (
    <header
      className="sticky top-0 z-50"
      style={{ background: 'var(--color-bg-primary)', borderBottom: '1px solid var(--color-border)' }}
    >
      <div className="ui-container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link to="/" aria-label="FINODIV home" className="flex items-center rounded-lg">
            <Wordmark size={30} />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            <NavLink to="/courses" className="ui-navlink">Courses</NavLink>
            {SECTION_LINKS.map(link => (
              <button key={link.section} type="button" className="ui-navlink" onClick={() => goToSection(link.section)}>
                {link.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <IconButton icon={ThemeIcon} label={isDarkMode ? 'Use light theme' : 'Use dark theme'} onClick={onToggleTheme} />
          <ButtonLink to="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">Log in</ButtonLink>
          <ButtonLink to="/login" state={{ mode: 'signup' }} size="sm" className="hidden sm:inline-flex">Create account</ButtonLink>
          <IconButton
            icon={open ? X : Menu}
            label={open ? 'Close menu' : 'Open menu'}
            className="lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(o => !o)}
          />
        </div>
      </div>

      {open && (
        <div
          id="mobile-menu"
          className="lg:hidden"
          style={{ borderTop: '1px solid var(--color-border)', background: 'var(--color-bg-primary)' }}
        >
          <nav aria-label="Main" className="ui-container flex flex-col py-3">
            <NavLink to="/courses" className="ui-navlink" style={{ height: 48, fontSize: 17 }}>Courses</NavLink>
            {SECTION_LINKS.map(link => (
              <button
                key={link.section}
                type="button"
                className="ui-navlink"
                style={{ height: 48, fontSize: 17, justifyContent: 'flex-start' }}
                onClick={() => goToSection(link.section)}
              >
                {link.label}
              </button>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 pb-2 sm:hidden">
              <ButtonLink to="/login" variant="secondary">Log in</ButtonLink>
              <ButtonLink to="/login" state={{ mode: 'signup' }}>Create account</ButtonLink>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
