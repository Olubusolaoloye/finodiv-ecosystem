import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Award, BadgeCheck, Briefcase, Check, CheckCircle2, ClipboardCheck, MapPin, Play, PlayCircle } from 'lucide-react';
import { Avatar, Badge } from '../ds';
import { PHOTOS } from '../../lib/images';
import { useReducedMotion } from '../../lib/motion';
import { PhotoImg } from './Media';

const STEP_MS = 5200;

const LearnScreen: React.FC = () => (
  <div className="flex h-full flex-col gap-4">
    <div className="relative overflow-hidden" style={{ borderRadius: 16, aspectRatio: '16 / 9' }}>
      <PhotoImg photo={PHOTOS.lesson} ratio={0.5625} sizes="(min-width: 1024px) 40vw, 90vw" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(9,8,26,0.75), rgba(9,8,26,0.1))' }} />
      <span className="absolute left-1/2 top-1/2 inline-flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full" style={{ background: '#FFFFFF', color: '#18152B' }}>
        <Play size={22} style={{ marginLeft: 3, fill: 'currentColor' }} />
      </span>
      <div className="absolute inset-x-4 bottom-3 flex items-center gap-3 text-white">
        <span className="t-small" style={{ fontWeight: 600 }}>Lesson 4: Writing your first token</span>
        <span className="num ml-auto t-caption" style={{ color: 'rgba(255,255,255,0.8)' }}>12:40</span>
      </div>
    </div>
    <div className="ui-card flex items-center gap-4 p-4">
      <div className="min-w-0 flex-1">
        <p className="t-caption">4 of 12 lessons complete</p>
        <div className="ui-progress mt-2" style={{ height: 8 }}><span style={{ width: '33%' }} /></div>
      </div>
      <span className="ui-btn ui-btn--primary ui-btn--sm" aria-hidden><CheckCircle2 /> +50 XP</span>
    </div>
  </div>
);

const BuildScreen: React.FC = () => (
  <div className="flex h-full flex-col gap-4">
    <div className="ui-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="t-caption">Final project</p>
          <p className="mt-1" style={{ fontWeight: 600, fontSize: 17 }}>ERC-20 token with a vesting schedule</p>
        </div>
        <Badge tone="success" icon={Check}>Graded</Badge>
      </div>
      <div className="mt-5 flex items-end gap-2">
        <span className="num" style={{ fontFamily: 'var(--font-display)', fontSize: 44, fontWeight: 700, lineHeight: 1 }}>86</span>
        <span className="num pb-1.5 t-secondary">/100</span>
      </div>
    </div>
    <div className="ui-card flex gap-3 p-5">
      <Avatar name="Chen Wei" size={36} />
      <div>
        <p className="t-small" style={{ fontWeight: 600 }}>Feedback from your educator</p>
        <p className="mt-1 t-small t-secondary">“Clear tests and a tidy deploy script. Emit an event on each release and this is production ready.”</p>
      </div>
    </div>
  </div>
);

const ProveScreen: React.FC = () => (
  <div className="flex h-full items-center justify-center">
    <div className="ui-card w-full max-w-md p-3" style={{ borderRadius: 18, boxShadow: 'var(--shadow-md)' }}>
      <div className="px-6 py-7" style={{ border: '1px solid var(--color-border-strong)', borderRadius: 12, background: 'var(--color-bg-primary)' }}>
        <div className="flex items-center justify-between">
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 750, letterSpacing: '0.02em', color: 'var(--color-accent-ink)' }}>FINODIV</span>
          <Badge tone="success" icon={BadgeCheck}>On-chain</Badge>
        </div>
        <p className="mt-7 t-caption">Certificate of completion</p>
        <p className="mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>Advanced Solidity Development</p>
        <p className="mt-2 t-small t-secondary">Awarded to Amara Okafor</p>
        <div className="mt-6 flex items-center justify-between t-caption">
          <span>Issued 12 Nov 2026</span>
          <span className="t-mono">0x8f3a…c21d</span>
        </div>
      </div>
    </div>
  </div>
);

const JOBS = [
  { title: 'Junior Solidity engineer', company: 'DeFi startup', place: 'Remote', applied: true },
  { title: 'Smart contract auditor', company: 'Audit firm', place: 'Lagos, hybrid', applied: false },
  { title: 'Web3 community lead', company: 'Web3 agency', place: 'Remote', applied: false },
];

const HiredScreen: React.FC = () => (
  <div className="flex h-full flex-col gap-3">
    {JOBS.map(job => (
      <div key={job.title} className="ui-card flex items-center gap-4 p-4">
        <Avatar name={job.company} size={40} square />
        <div className="min-w-0 flex-1">
          <p className="truncate" style={{ fontWeight: 600 }}>{job.title}</p>
          <p className="flex items-center gap-1.5 t-caption"><MapPin size={13} aria-hidden /> {job.company}, {job.place}</p>
        </div>
        {job.applied
          ? <Badge tone="success" icon={Check}>Applied</Badge>
          : <span className="ui-btn ui-btn--secondary ui-btn--sm" aria-hidden>Apply</span>}
      </div>
    ))}
  </div>
);

const STEPS: Array<{ icon: LucideIcon; title: string; body: string; screen: React.FC }> = [
  { icon: PlayCircle, title: 'Learn', body: 'Video lessons and notes you take at your own pace.', screen: LearnScreen },
  { icon: ClipboardCheck, title: 'Build', body: 'Submit a real project and get graded feedback.', screen: BuildScreen },
  { icon: Award, title: 'Prove', body: 'Claim a certificate anyone can check on-chain.', screen: ProveScreen },
  { icon: Briefcase, title: 'Get hired', body: 'Apply to roles on the FINODIV jobs board.', screen: HiredScreen },
];

const ProductTour: React.FC = () => {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const Screen = STEPS[active].screen;
  const next = () => setActive(a => (a + 1) % STEPS.length);

  return (
    <section id="how-it-works" className="ui-section">
      <div className="ui-container">
        <h2 className="t-h2" style={{ maxWidth: '16ch' }}>From first lesson to first job</h2>

        <div
          className="mt-10 grid items-stretch gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          <div role="tablist" aria-label="How FINODIV works" aria-orientation="vertical" className="flex flex-col gap-2">
            {STEPS.map(({ icon: Icon, title, body }, i) => {
              const selected = i === active;
              return (
                <button
                  key={title}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls="tour-panel"
                  onClick={() => setActive(i)}
                  className="relative overflow-hidden px-5 py-4 text-left"
                  style={{
                    borderRadius: 16,
                    border: `1px solid ${selected ? 'var(--color-border-strong)' : 'transparent'}`,
                    background: selected ? 'var(--color-bg-card)' : 'transparent',
                    boxShadow: selected ? 'var(--shadow-sm)' : 'none',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s, border-color 0.2s',
                  }}
                >
                  <span className="flex items-center gap-3.5">
                    <span
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center"
                      style={{ borderRadius: 12, background: selected ? 'var(--color-accent-solid)' : 'var(--color-accent-soft)', color: selected ? '#fff' : 'var(--color-accent)' }}
                    >
                      <Icon size={19} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block" style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 650, letterSpacing: '-0.01em' }}>{title}</span>
                      {selected && <span className="ui-swap block t-small t-secondary">{body}</span>}
                    </span>
                  </span>
                  {selected && !reduced && (
                    <span className="absolute inset-x-5 bottom-0 h-0.5 overflow-hidden rounded-full" style={{ background: 'var(--color-border)' }}>
                      <span
                        key={active}
                        className="ui-fill block h-full"
                        style={{ background: 'var(--color-accent)', animationDuration: `${STEP_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                        onAnimationEnd={next}
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            id="tour-panel"
            role="tabpanel"
            className="relative min-h-[380px] overflow-hidden p-5 sm:p-8"
            style={{ borderRadius: 24, background: 'var(--color-bg-deep)', border: '1px solid var(--color-border)' }}
          >
            <div key={active} className="ui-swap h-full"><Screen /></div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProductTour;
