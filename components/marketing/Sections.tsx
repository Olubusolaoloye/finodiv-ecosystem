import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus } from 'lucide-react';
import { ButtonLink } from '../ds';
import { mailto } from '../../lib/site';
import { PHOTOS } from '../../lib/images';
import type { Photo } from '../../lib/images';
import { PhotoImg } from './Media';

/* ── Audiences ────────────────────────────────────────────────────── */

type AudienceAction = { to: string; state?: unknown } | { href: string };

const AUDIENCES: Array<{ title: string; body: string; cta: string; photo: Photo; action: AudienceAction }> = [
  { title: 'Hire graduates', body: 'Post roles and shortlist people with proof of their skills.', cta: 'Create an employer account', photo: PHOTOS.employers, action: { to: '/login', state: { mode: 'signup', role: 'EMPLOYER' } } },
  { title: 'Teach a course', body: 'Publish lessons, set projects and grade your learners.', cta: 'Apply to teach', photo: PHOTOS.educators, action: { to: '/login', state: { mode: 'signup', role: 'EDUCATOR' } } },
  { title: 'Train your team', body: 'Web3 and digital training planned around your goals.', cta: 'Ask about team training', photo: PHOTOS.teams, action: { href: mailto('Team training enquiry') } },
  { title: 'Courses for teens', body: 'Coding, Web3 and design for learners aged 10 to 17.', cta: 'Ask about teen courses', photo: PHOTOS.teens, action: { href: mailto('Teen courses enquiry') } },
];

const AudienceCard: React.FC<typeof AUDIENCES[number]> = ({ title, body, cta, photo, action }) => {
  const inner = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden" style={{ borderRadius: 18 }}>
        <PhotoImg photo={photo} ratio={0.75} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 85vw" className="ui-zoom absolute inset-0 h-full w-full object-cover" />
      </div>
      <h3 className="mt-5" style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 650, letterSpacing: '-0.015em' }}>{title}</h3>
      <p className="mt-1.5 t-small t-secondary">{body}</p>
      <span className="mt-3 inline-flex items-center gap-1 t-small" style={{ color: 'var(--color-accent-ink)', fontWeight: 600 }}>
        {cta} <ArrowUpRight size={16} aria-hidden />
      </span>
    </>
  );
  const className = 'group block rounded-[20px] p-2 pb-4';
  return 'to' in action
    ? <Link to={action.to} state={action.state} className={className}>{inner}</Link>
    : <a href={action.href} className={className}>{inner}</a>;
};

export const AudienceSection: React.FC = () => (
  <section id="employers" className="ui-section">
    <div className="ui-container">
      <h2 className="t-h2">Hire, teach or train with us</h2>
      <div className="ui-scroll-x mt-10 gap-3 sm:grid sm:grid-cols-2 sm:gap-6 lg:grid-cols-4" style={{ scrollSnapType: 'x mandatory' }}>
        {AUDIENCES.map(a => (
          <div key={a.title} className="w-[80%] shrink-0 sm:w-auto" style={{ scrollSnapAlign: 'start' }}><AudienceCard {...a} /></div>
        ))}
      </div>
    </div>
  </section>
);

/* ── FAQ ──────────────────────────────────────────────────────────── */

const FAQS = [
  { q: 'Do I need experience?', a: 'No. Start with a Beginner course. Every course shows its level before you pay.' },
  { q: 'How do I pay?', a: 'In Naira through Paystack by card, bank transfer or USSD, or in USDT from a connected wallet.' },
  { q: 'How long does a course take?', a: 'Each course lists its length. You learn at your own pace and your progress is saved.' },
  { q: 'Do I need a crypto wallet?', a: 'Only to pay in USDT or to claim your certificate as an NFT.' },
  { q: 'Can I pay in instalments?', a: 'Email us before you enrol and we will talk through the options.', link: { label: 'Email us', href: mailto('Payment plan enquiry') } },
];

export const FAQSection: React.FC = () => (
  <section id="faq" className="ui-section" style={{ background: 'var(--color-bg-deep)', borderBlock: '1px solid var(--color-border)' }}>
    <div className="ui-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
      <div>
        <h2 className="t-h2">Questions?</h2>
        <p className="t-lead mt-3">Quick answers before you enrol.</p>
      </div>
      <div>
        {FAQS.map(item => (
          <details key={item.q} className="ui-disclosure">
            <summary>{item.q}<Plus aria-hidden /></summary>
            <div>
              <p>{item.a}</p>
              {item.link && <a href={item.link.href} className="ui-link mt-2 inline-block">{item.link.label}</a>}
            </div>
          </details>
        ))}
      </div>
    </div>
  </section>
);

/* ── Closing call to action ───────────────────────────────────────── */

export const ClosingCTA: React.FC = () => (
  <section className="ui-container py-20 lg:py-28">
    <div className="grid overflow-hidden lg:grid-cols-2" style={{ borderRadius: 28, background: 'var(--color-accent-solid)' }}>
      <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-14">
        <h2 className="t-h1" style={{ color: '#FFFFFF', maxWidth: '12ch' }}>Start learning today.</h2>
        <p className="mt-4" style={{ fontSize: 18, lineHeight: 1.55, color: 'rgba(255,255,255,0.85)' }}>Free to join. Pay only when you enrol.</p>
        <div className="mt-8">
          <ButtonLink to="/courses" variant="inverse" size="lg">Browse courses</ButtonLink>
        </div>
      </div>
      <div className="relative min-h-[280px] lg:min-h-[420px]">
        <PhotoImg photo={PHOTOS.closing} ratio={0.8} sizes="(min-width: 1024px) 45vw, 100vw" className="absolute inset-0 h-full w-full object-cover" />
      </div>
    </div>
  </section>
);
