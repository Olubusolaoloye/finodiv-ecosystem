import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUp, CreditCard, Mail } from 'lucide-react';
import { Wordmark } from '../Logo';
import { mailto, scrollToSection, SUPPORT_EMAIL, WEB3_ACADEMY_URL } from '../../lib/site';
import { BrandIcon, GooglePlayBadge } from './Media';

type FooterLink =
  | { label: string; to: string; state?: unknown }
  | { label: string; href: string }
  | { label: string; section: string };

const COLUMNS: Array<{ heading: string; links: FooterLink[] }> = [
  {
    heading: 'Learn',
    links: [
      { label: 'All courses', to: '/courses' },
      { label: 'How it works', section: 'how-it-works' },
      { label: 'Web3 Academy app', section: 'app' },
      { label: 'Create an account', to: '/login', state: { mode: 'signup' } },
    ],
  },
  {
    heading: 'Work with us',
    links: [
      { label: 'Hire graduates', to: '/login', state: { mode: 'signup', role: 'EMPLOYER' } },
      { label: 'Teach on FINODIV', to: '/login', state: { mode: 'signup', role: 'EDUCATOR' } },
      { label: 'Team training', href: mailto('Team training enquiry') },
      { label: 'FINODIV Studio', href: mailto('FINODIV Studio quote request') },
    ],
  },
  {
    heading: 'Help',
    links: [
      { label: 'Questions', section: 'faq' },
      { label: 'Contact support', href: mailto('Support request') },
      { label: 'App privacy policy', to: '/web3academy/privacy' },
    ],
  },
];

const linkStyle: React.CSSProperties = { color: 'var(--color-text-secondary)', fontSize: 15 };

const Footer: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const goToSection = (id: string) => {
    if (location.pathname === '/') scrollToSection(id);
    else navigate('/', { state: { scrollTo: id } });
  };

  return (
    <footer style={{ borderTop: '1px solid var(--color-border)', background: 'var(--color-bg-deep)' }}>
      <div className="ui-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] lg:py-16">
        <div>
          <Link to="/" aria-label="FINODIV home" className="inline-flex rounded-lg"><Wordmark size={28} /></Link>
          <p className="mt-4 t-secondary" style={{ maxWidth: '30ch', fontSize: 15 }}>
            Web3 and digital skills courses, with a jobs board at the end.
          </p>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="ui-link mt-4 inline-flex items-center gap-2 t-small">
            <Mail size={16} aria-hidden /> {SUPPORT_EMAIL}
          </a>
          <div className="mt-6"><GooglePlayBadge href={WEB3_ACADEMY_URL} /></div>
        </div>
        {COLUMNS.map(column => (
          <nav key={column.heading} aria-label={column.heading}>
            <h2 style={{ fontFamily: 'var(--font-sans)', fontSize: 14, fontWeight: 600, letterSpacing: 0, color: 'var(--color-text-primary)' }}>{column.heading}</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {column.links.map(link => (
                <li key={link.label}>
                  {'to' in link ? (
                    <Link to={link.to} state={link.state} className="ui-link" style={linkStyle}>{link.label}</Link>
                  ) : 'href' in link ? (
                    <a href={link.href} className="ui-link" style={linkStyle}>{link.label}</a>
                  ) : (
                    <button type="button" onClick={() => goToSection(link.section)} className="ui-link text-left" style={linkStyle}>{link.label}</button>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div style={{ borderTop: '1px solid var(--color-border)' }}>
        <div className="ui-container flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 t-small t-secondary">
            <span className="t-muted">We accept</span>
            <span className="inline-flex items-center gap-1.5"><CreditCard size={17} aria-hidden /> Paystack</span>
            <span className="inline-flex items-center gap-1.5"><BrandIcon name="tether" size={17} /> USDT</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 t-caption">
            <span>© {new Date().getFullYear()} FINODIV</span>
            <span>Naira prices follow the US dollar list price.</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="ui-link inline-flex items-center gap-1 t-caption"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              <ArrowUp size={14} aria-hidden /> Back to top
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
