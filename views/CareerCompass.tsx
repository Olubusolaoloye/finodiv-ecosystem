import React, { useState } from 'react';
import { ArrowLeft, BookOpen, Briefcase, Clock, Compass, RotateCcw, TrendingUp, Wallet } from 'lucide-react';
import { CAREER_PATHS, CAREER_QUESTIONS } from '../constants';
import { CareerPath } from '../types';
import { Badge, Button, ButtonLink, Card, Progress } from '../components/ds';

const PREVIEW_IDS = ['SCD', 'FWD', 'WCM'];
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const PathPreview: React.FC<{ path: CareerPath; offset: number }> = ({ path, offset }) => (
  <Card className="w-full max-w-sm p-5" style={{ borderRadius: 18, boxShadow: 'var(--shadow-md)', transform: `translateX(${offset}px)` }}>
    <p className="t-caption">Career path</p>
    <p className="mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 650, lineHeight: 1.2 }}>{path.title}</p>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 t-small t-secondary">
      {path.freelanceRate && <span className="num inline-flex items-center gap-1.5"><Wallet size={14} aria-hidden /> {path.freelanceRate}</span>}
      <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden /> {path.duration}</span>
    </div>
  </Card>
);

const CareerCompass: React.FC = () => {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [results, setResults] = useState<CareerPath[] | null>(null);

  const total = CAREER_QUESTIONS.length;
  const pathCount = Object.keys(CAREER_PATHS).length;

  const start = () => { setStep(1); setAnswers([]); setResults(null); };

  const choose = (optionIndex: number) => {
    const next = [...answers, optionIndex];
    setAnswers(next);
    if (step < total) { setStep(step + 1); return; }
    const scores: Record<string, number> = Object.fromEntries(Object.keys(CAREER_PATHS).map(id => [id, 0]));
    next.forEach((answer, q) => {
      Object.entries(CAREER_QUESTIONS[q].options[answer]?.impact ?? {}).forEach(([id, value]) => { scores[id] = (scores[id] || 0) + value; });
    });
    setResults(Object.keys(scores).sort((a, b) => scores[b] - scores[a]).slice(0, 3).map(id => CAREER_PATHS[id]));
    setStep(total + 1);
  };

  const back = () => {
    if (step > 1) { setStep(step - 1); setAnswers(answers.slice(0, -1)); }
    else setStep(0);
  };

  if (step === 0) {
    return (
      <div className="ui-page">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
          <div>
            <span className="inline-flex h-12 w-12 items-center justify-center" style={{ borderRadius: 14, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
              <Compass size={24} aria-hidden />
            </span>
            <h1 className="t-h1 mt-6" style={{ maxWidth: '14ch' }}>Find the Web3 career that fits you</h1>
            <p className="t-lead mt-4" style={{ maxWidth: '40ch' }}>
              Answer {total} quick questions. We match you with one of {pathCount} career paths, with typical freelance rates and where to find work.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button size="lg" icon={Compass} onClick={start}>Start the Compass</Button>
              <span className="t-small t-muted">About 3 minutes</span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-3 lg:items-start" aria-hidden>
            {PREVIEW_IDS.map((id, i) => CAREER_PATHS[id] && <PathPreview key={id} path={CAREER_PATHS[id]} offset={[0, 28, 8][i]} />)}
          </div>
        </div>
      </div>
    );
  }

  if (step <= total) {
    const question = CAREER_QUESTIONS[step - 1];
    return (
      <div className="ui-page">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-4">
            <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={back} className="-ml-3">Back</Button>
            <span className="num t-small t-muted">Question {step} of {total}</span>
          </div>
          <Progress value={(step / total) * 100} label="Compass progress" className="mt-3" />

          <h1 key={step} className="ui-swap mt-10" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.5rem, 3vw, 2rem)', fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' }}>
            {question.question}
          </h1>

          <div key={`options-${step}`} className="ui-swap mt-8 flex flex-col gap-3">
            {question.options.map((option, i) => (
              <button
                key={option.label}
                type="button"
                onClick={() => choose(i)}
                className="ui-card ui-card--interactive flex w-full items-center gap-4 px-5 py-4 text-left"
                style={{ cursor: 'pointer' }}
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center t-small" style={{ borderRadius: 10, background: 'var(--color-accent-soft)', color: 'var(--color-accent-ink)', fontWeight: 700 }}>
                  {LETTERS[i]}
                </span>
                <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.45 }}>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!results) return null;
  const [primary, ...alternatives] = results;

  return (
    <div className="ui-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-small t-muted">Your Compass result</p>
          <h1 className="t-title mt-1">You are a natural fit for {primary.title}</h1>
        </div>
        <Button variant="secondary" icon={RotateCcw} onClick={start}>Retake</Button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-6 sm:p-8" style={{ borderRadius: 'var(--radius-xl)' }}>
          <Badge tone="accent">Best match</Badge>
          <h2 className="mt-4" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', letterSpacing: '-0.02em' }}>{primary.title}</h2>
          <p className="mt-3 t-secondary" style={{ maxWidth: '62ch' }}>{primary.description}</p>

          <dl className="mt-7 grid gap-5 sm:grid-cols-3">
            <div>
              <dt className="flex items-center gap-1.5 t-caption"><TrendingUp size={14} aria-hidden /> Demand</dt>
              <dd className="mt-1" style={{ fontWeight: 600 }}>{primary.demand}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 t-caption"><Clock size={14} aria-hidden /> Time to job-ready</dt>
              <dd className="mt-1" style={{ fontWeight: 600 }}>{primary.duration}</dd>
            </div>
            {primary.freelanceRate && (
              <div>
                <dt className="flex items-center gap-1.5 t-caption"><Wallet size={14} aria-hidden /> Freelance rate</dt>
                <dd className="num mt-1" style={{ fontWeight: 600 }}>{primary.freelanceRate}</dd>
              </div>
            )}
          </dl>

          <div className="mt-7 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="t-small" style={{ fontWeight: 600 }}>Skills to learn</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{primary.skills.map(s => <Badge key={s}>{s}</Badge>)}</div>
            </div>
            <div>
              <p className="t-small" style={{ fontWeight: 600 }}>You are likely</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{primary.traits.map(t => <Badge key={t}>{t}</Badge>)}</div>
            </div>
          </div>

          {primary.platforms && primary.platforms.length > 0 && (
            <div className="mt-6">
              <p className="t-small" style={{ fontWeight: 600 }}>Where to find work</p>
              <p className="mt-1 t-small t-secondary">{primary.platforms.join(', ')}</p>
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/courses" icon={BookOpen}>Find a course for this path</ButtonLink>
            <ButtonLink to="/jobs" variant="secondary" icon={Briefcase}>See open roles</ButtonLink>
          </div>
        </Card>

        <div>
          <h2 style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Also worth a look</h2>
          <div className="mt-3 flex flex-col gap-3">
            {alternatives.map(path => (
              <Card key={path.id} className="p-5">
                <p style={{ fontWeight: 600, fontSize: 16 }}>{path.title}</p>
                <p className="mt-1.5 t-small t-secondary line-clamp-3">{path.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 t-caption">
                  {path.freelanceRate && <span className="num inline-flex items-center gap-1"><Wallet size={13} aria-hidden /> {path.freelanceRate}</span>}
                  <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden /> {path.duration}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CareerCompass;
