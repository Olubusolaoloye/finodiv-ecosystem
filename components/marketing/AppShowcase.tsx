import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Segmented } from '../ds';
import { WEB3_ACADEMY_URL } from '../../lib/site';
import { GooglePlayBadge } from './Media';

const BOARD = { width: 1378, screenWidth: 446, screenHeight: 960, top: 14 };
const SCREENS = [
  { key: 'welcome', label: 'Welcome', x: 14, alt: 'Web3 Academy welcome screen' },
  { key: 'home', label: 'Home', x: 473, alt: 'Web3 Academy home screen with lessons, XP and modules' },
  { key: 'profile', label: 'Profile', x: 931, alt: 'Web3 Academy profile screen with level, streak and badges' },
] as const;

type ScreenKey = typeof SCREENS[number]['key'];

const ScreenCrop: React.FC<{ src: string; x: number; alt: string; className: string }> = ({ src, x, alt, className }) => (
  <img
    src={src}
    alt={alt}
    loading="lazy"
    className={className}
    style={{
      position: 'absolute',
      maxWidth: 'none',
      width: `${(BOARD.width / BOARD.screenWidth) * 100}%`,
      left: `${(-x / BOARD.screenWidth) * 100}%`,
      top: `${(-BOARD.top / BOARD.screenHeight) * 100}%`,
    }}
  />
);

const Phone: React.FC<{ screen: ScreenKey }> = ({ screen }) => {
  const current = SCREENS.find(s => s.key === screen) ?? SCREENS[1];
  return (
    <div className="w-[min(100%,300px)] p-2.5" style={{ borderRadius: 44, background: '#0B0A16', boxShadow: 'var(--shadow-lg)' }}>
      <div className="relative overflow-hidden" style={{ borderRadius: 34, aspectRatio: `${BOARD.screenWidth} / ${BOARD.screenHeight}`, background: '#0B0A16' }}>
        <div key={current.key} className="ui-xfade absolute inset-0">
          <ScreenCrop src="/w3a-light.png" x={current.x} alt={current.alt} className="theme-light-only" />
          <ScreenCrop src="/w3a-dark.png" x={current.x} alt={current.alt} className="theme-dark-only" />
        </div>
      </div>
    </div>
  );
};

const AppShowcase: React.FC = () => {
  const [screen, setScreen] = useState<ScreenKey>('home');
  return (
    <section id="app" className="ui-section" style={{ background: 'var(--color-bg-deep)', borderBlock: '1px solid var(--color-border)' }}>
      <div className="ui-container grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="t-h2" style={{ maxWidth: '14ch' }}>Web3 Academy, free on your phone</h2>
          <p className="t-lead mt-4" style={{ maxWidth: '34ch' }}>Bite-size lessons, flashcards and a daily quiz.</p>
          <ul className="mt-7 flex flex-col gap-3">
            {['43 lessons across 8 modules', 'Works offline once loaded', 'No sign-up needed'].map(item => (
              <li key={item} className="flex items-center gap-3 t-secondary">
                <Check size={18} aria-hidden style={{ color: 'var(--color-accent)' }} /> {item}
              </li>
            ))}
          </ul>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <GooglePlayBadge href={WEB3_ACADEMY_URL} />
            <Link to="/web3academy/privacy" className="ui-link t-small" style={{ color: 'var(--color-text-muted)' }}>App privacy policy</Link>
          </div>
        </div>
        <div className="flex flex-col items-center gap-6">
          <Phone screen={screen} />
          <Segmented
            label="Show an app screen"
            value={screen}
            onChange={setScreen}
            options={SCREENS.map(s => ({ value: s.key, label: s.label }))}
          />
        </div>
      </div>
    </section>
  );
};

export default AppShowcase;
