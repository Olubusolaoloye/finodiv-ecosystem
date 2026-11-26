import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { BadgeCheck, Check, ClipboardCheck, CreditCard, MessagesSquare, Send, Trophy } from 'lucide-react';
import { ButtonLink } from '../ds';
import { PHOTOS } from '../../lib/images';
import { useReducedMotion } from '../../lib/motion';
import { BrandIcon, PhotoImg } from './Media';

const EVENTS: Array<{ icon: LucideIcon; title: string; detail: string }> = [
  { icon: Send, title: 'Application sent', detail: 'Junior Solidity engineer, remote' },
  { icon: ClipboardCheck, title: 'Project graded 86/100', detail: 'ERC-20 token with vesting' },
  { icon: BadgeCheck, title: 'Certificate claimed', detail: 'Advanced Solidity Development' },
  { icon: MessagesSquare, title: 'New voice note', detail: 'Smart contracts chat' },
];

const LiveActivity: React.FC = () => {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const t = window.setInterval(() => setI(n => (n + 1) % EVENTS.length), 3200);
    return () => window.clearInterval(t);
  }, [reduced, paused]);

  const { icon: Icon, title, detail } = EVENTS[i];
  return (
    <div
      className="ui-card w-[17.5rem] p-3.5"
      style={{ borderRadius: 18, boxShadow: 'var(--shadow-lg)' }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-hidden
    >
      <div key={i} className="ui-swap flex items-center gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center" style={{ borderRadius: 12, background: 'var(--color-accent-solid)', color: '#fff' }}>
          <Icon size={19} />
        </span>
        <span className="min-w-0">
          <span className="block truncate" style={{ fontWeight: 600, fontSize: 14.5 }}>{title}</span>
          <span className="block truncate t-caption">{detail}</span>
        </span>
      </div>
      <div className="mt-3 flex gap-1">
        {EVENTS.map((_, n) => (
          <span key={n} className="h-1 flex-1 rounded-full" style={{ background: n === i ? 'var(--color-accent)' : 'var(--color-border)' }} />
        ))}
      </div>
    </div>
  );
};

const XpCard: React.FC = () => (
  <div className="ui-card w-[13.5rem] p-4" style={{ borderRadius: 18, boxShadow: 'var(--shadow-lg)' }} aria-hidden>
    <div className="flex items-center justify-between">
      <span className="inline-flex items-center gap-1.5 t-small" style={{ fontWeight: 600 }}>
        <Trophy size={16} style={{ color: 'var(--color-accent)' }} /> Level 3
      </span>
      <span className="num px-2 py-0.5 t-caption" style={{ borderRadius: 999, background: 'var(--color-success-soft)', color: 'var(--color-success)', fontWeight: 600 }}>+50 XP</span>
    </div>
    <div className="ui-progress mt-3" style={{ height: 8 }}>
      <span className="ui-fill" style={{ width: '72%', animationDuration: '1.4s', animationDelay: '0.7s' }} />
    </div>
    <p className="mt-2 t-caption">Lesson 4 complete</p>
  </div>
);

const HeroVisual: React.FC = () => (
  <div className="ui-enter ui-enter-2 relative mx-auto w-full max-w-[30rem] lg:max-w-none">
    <div className="relative overflow-hidden" style={{ borderRadius: 28, aspectRatio: '4 / 5' }}>
      <PhotoImg photo={PHOTOS.hero} ratio={1.25} eager sizes="(min-width: 1024px) 40vw, 92vw" className="absolute inset-0 h-full w-full object-cover" />
    </div>
    <div className="ui-enter ui-enter-3 absolute -left-2 bottom-8 sm:-left-10">
      <LiveActivity />
    </div>
    <div className="ui-enter ui-enter-4 absolute -right-2 top-8 sm:-right-8">
      <XpCard />
    </div>
  </div>
);

const Hero: React.FC = () => (
  <section className="ui-container pb-14 pt-10 sm:pt-14 lg:pb-20 lg:pt-16">
    <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-20">
      <div>
        <h1 className="ui-enter t-display" style={{ maxWidth: '12ch' }}>Learn Web3 skills that get you hired.</h1>
        <p className="ui-enter ui-enter-1 t-lead mt-6" style={{ maxWidth: '31rem' }}>
          Self-paced courses, graded projects and on-chain certificates, with a jobs board waiting at the end.
        </p>
        <div className="ui-enter ui-enter-2 mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
          <ButtonLink to="/courses" size="lg">Browse courses</ButtonLink>
          <Link to="/login" state={{ mode: 'signup' }} className="ui-link">or create a free account</Link>
        </div>
        <ul className="ui-enter ui-enter-3 mt-9 flex flex-wrap gap-x-6 gap-y-2">
          {['Free to join', 'Pay in Naira', 'Learn on any device'].map(item => (
            <li key={item} className="flex items-center gap-2 t-small t-secondary">
              <Check size={16} aria-hidden style={{ color: 'var(--color-accent)' }} /> {item}
            </li>
          ))}
        </ul>
      </div>
      <HeroVisual />
    </div>
  </section>
);

export const TrustStrip: React.FC = () => (
  <div className="ui-container pb-16 lg:pb-20">
    <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 px-6 py-5" style={{ borderRadius: 'var(--radius-xl)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)' }}>
      <span className="t-small t-muted">Pay, prove and learn with</span>
      <span className="inline-flex items-center gap-2" style={{ fontWeight: 600 }}><CreditCard size={20} aria-hidden /> Paystack</span>
      <span className="inline-flex items-center gap-2" style={{ fontWeight: 600 }}><BrandIcon name="tether" /> USDT</span>
      <span className="inline-flex items-center gap-2" style={{ fontWeight: 600 }}><BrandIcon name="bnbchain" /> BNB Chain</span>
      <span className="inline-flex items-center gap-2" style={{ fontWeight: 600 }}><BrandIcon name="googleplay" /> Google Play</span>
    </div>
  </div>
);

export default Hero;
