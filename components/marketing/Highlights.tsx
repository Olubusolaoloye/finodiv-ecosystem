import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Play, RotateCcw } from 'lucide-react';
import { CAREER_PATHS } from '../../constants';
import { PHOTOS } from '../../lib/images';
import { Avatar, Badge } from '../ds';
import { PhotoImg } from './Media';

const OPTIONS: Array<{ label: string; path: keyof typeof CAREER_PATHS }> = [
  { label: 'Writing code that has to be right', path: 'SCD' },
  { label: 'Designing screens people enjoy', path: 'FWD' },
  { label: 'Growing an online community', path: 'WCM' },
  { label: 'Finding patterns in data', path: 'BDA' },
];

const CompassTaster: React.FC = () => {
  const [picked, setPicked] = useState<keyof typeof CAREER_PATHS | null>(null);
  const path = picked ? CAREER_PATHS[picked] : null;

  return (
    <div className="ui-card flex flex-col p-6 sm:p-7" style={{ borderRadius: 24 }}>
      <div className="flex items-center gap-2 t-small" style={{ color: 'var(--color-accent-ink)', fontWeight: 600 }}>
        <Compass size={17} aria-hidden /> Career Compass
      </div>
      {path ? (
        <div className="ui-swap mt-4 flex flex-1 flex-col" aria-live="polite">
          <p className="t-small t-muted">Your match</p>
          <p className="mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>{path.title}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {path.freelanceRate && (
              <div><dt className="t-caption">Freelance rate</dt><dd className="num t-small" style={{ fontWeight: 600 }}>{path.freelanceRate}</dd></div>
            )}
            <div><dt className="t-caption">Time to job-ready</dt><dd className="t-small" style={{ fontWeight: 600 }}>{path.duration}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {path.skills.slice(0, 3).map(skill => <Badge key={skill}>{skill}</Badge>)}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-6">
            <Link to="/login" state={{ mode: 'signup' }} className="ui-link">Take the full Compass</Link>
            <button type="button" onClick={() => setPicked(null)} className="ui-link inline-flex items-center gap-1.5 t-small" style={{ color: 'var(--color-text-muted)' }}>
              <RotateCcw size={14} aria-hidden /> Try again
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <p style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>Which sounds most like you?</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {OPTIONS.map(option => (
              <button
                key={option.path}
                type="button"
                onClick={() => setPicked(option.path)}
                className="ui-chip justify-start text-left"
                style={{ height: 'auto', minHeight: 48, padding: '10px 14px', borderRadius: 14, whiteSpace: 'normal', lineHeight: 1.35 }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const Waveform: React.FC = () => (
  <span className="flex h-6 items-center gap-[3px]" aria-hidden>
    {[6, 12, 18, 10, 22, 14, 8, 16, 20, 12, 7, 15, 19, 9, 13, 6].map((h, i) => (
      <span key={i} className="w-[3px] rounded-full" style={{ height: h, background: i < 7 ? '#FFFFFF' : 'rgba(255,255,255,0.45)' }} />
    ))}
  </span>
);

const ChatsPreview: React.FC = () => (
  <div className="ui-card flex flex-col p-6 sm:p-7" style={{ borderRadius: 24 }}>
    <p style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>Ask in the chats</p>
    <p className="mt-1 t-small t-secondary">Course chatrooms with text, images and voice notes.</p>
    <div className="mt-5 flex flex-col gap-2.5" aria-hidden>
      <div className="flex items-end gap-2">
        <Avatar name="Tobi A" size={28} />
        <span className="max-w-[80%] px-3.5 py-2 t-small" style={{ borderRadius: '16px 16px 16px 4px', background: 'var(--color-bg-deep)', border: '1px solid var(--color-border)' }}>
          Why does my mint function revert?
        </span>
      </div>
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-2.5 px-3 py-2" style={{ borderRadius: '16px 16px 4px 16px', background: 'var(--color-accent-solid)', color: '#fff' }}>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.2)' }}><Play size={12} style={{ fill: 'currentColor', marginLeft: 1 }} /></span>
          <Waveform />
          <span className="num t-caption" style={{ color: 'rgba(255,255,255,0.85)' }}>0:24</span>
        </span>
      </div>
    </div>
  </div>
);

const Highlights: React.FC = () => (
  <section className="ui-section pt-0 lg:pt-0">
    <div className="ui-container">
      <h2 className="t-h2">Made for how you learn</h2>
      <div className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto]">
        <div className="group relative min-h-[360px] overflow-hidden lg:row-span-2" style={{ borderRadius: 24 }}>
          <PhotoImg photo={PHOTOS.learnAnywhere} sizes="(min-width: 1024px) 50vw, 100vw" className="ui-zoom absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(9,8,26,0.82) 0%, rgba(9,8,26,0.15) 55%, transparent 75%)' }} />
          <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
            <p style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em', maxWidth: '16ch' }}>
              Learn on your phone or laptop
            </p>
            <p className="mt-2" style={{ color: 'rgba(255,255,255,0.82)', maxWidth: '36ch' }}>Your progress saves to your account, so you can pick up anywhere.</p>
          </div>
        </div>
        <CompassTaster />
        <ChatsPreview />
      </div>
    </div>
  </section>
);

export default Highlights;
