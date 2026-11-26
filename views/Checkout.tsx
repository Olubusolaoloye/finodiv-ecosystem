import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, Lock, PlayCircle, ShoppingBag, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '../services/backend';
import { Course } from '../types';
import { Button, ButtonLink, Card, EmptyState, Notice, PageLoader } from '../components/ds';
import { formatNaira, formatUSD, shortAddress, usdToNaira } from '../lib/format';
import { formatDuration } from '../lib/useCourses';
import { photoForCategory } from '../lib/images';
import { PhotoImg } from '../components/marketing/Media';

interface CheckoutProps {
  userId: string;
  userEmail: string;
  walletAddress: string | null;
}

type Method = 'paystack' | 'usdt';
type Status = 'idle' | 'processing' | 'success' | 'error';

const PAYSTACK_KEY: string = (import.meta as any).env?.VITE_PAYSTACK_PUBLIC_KEY || 'pk_test_demo';

const METHODS: Array<{ id: Method; icon: LucideIcon; title: string; body: string }> = [
  { id: 'paystack', icon: CreditCard, title: 'Card, bank transfer or USSD', body: 'Pay in Naira through Paystack.' },
  { id: 'usdt', icon: Wallet, title: 'USDT on BNB Chain', body: 'Pay from your connected crypto wallet.' },
];

const Checkout: React.FC<CheckoutProps> = ({ userId, userEmail, walletAddress }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const courseId = params.get('course') ?? '';

  const [course, setCourse] = useState<Course | null | undefined>(undefined);
  const [method, setMethod] = useState<Method>('paystack');
  const [status, setStatus] = useState<Status>('idle');
  const [reference, setReference] = useState('');

  useEffect(() => {
    api.getCourses().then(list => setCourse(list.find(c => c.id === courseId) ?? null));
  }, [courseId]);

  if (course === undefined) return <PageLoader label="Loading checkout" />;

  if (!course) {
    return (
      <div className="ui-page">
        <EmptyState icon={ShoppingBag} title="Choose a course first" description="Checkout needs a course. Pick one from the catalog and press Enrol." action={<ButtonLink to="/courses">Browse courses</ButtonLink>} />
      </div>
    );
  }

  const priceNgn = usdToNaira(course.price);
  const needsWallet = method === 'usdt' && !walletAddress;

  const finish = async (paymentId: string, ref: string) => {
    const confirmed = await api.confirmPayment(paymentId, ref);
    await api.enrollCourse(userId, course.id);
    setReference(confirmed?.id || ref);
    setStatus('success');
  };

  const pay = async () => {
    setStatus('processing');
    try {
      const payment = await api.initiatePayment(userId, course.id, method === 'paystack' ? 'fiat_paystack' : 'crypto_usdt', course.price);
      const Paystack = (window as any).PaystackPop;
      if (method === 'paystack' && Paystack) {
        const handler = Paystack.setup({
          key: PAYSTACK_KEY,
          email: userEmail,
          amount: priceNgn * 100,
          currency: 'NGN',
          callback: (response: { reference: string }) => { finish(payment.id, response.reference); },
          onClose: () => setStatus('idle'),
        });
        handler.openIframe();
      } else {
        await new Promise(r => setTimeout(r, 1500));
        await finish(payment.id, method === 'usdt' ? `0x${Math.random().toString(16).slice(2, 18)}` : `REF-${Date.now()}`);
      }
    } catch {
      setStatus('error');
    }
  };

  if (status === 'success') {
    return (
      <div className="ui-page">
        <Card className="mx-auto max-w-lg p-8 text-center" style={{ borderRadius: 'var(--radius-xl)' }}>
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'var(--color-success-soft)', color: 'var(--color-success)' }}>
            <CheckCircle2 size={28} aria-hidden />
          </span>
          <h1 className="t-h2 mt-5" style={{ fontSize: 30 }}>You are enrolled</h1>
          <p className="mt-2 t-secondary">{course.title} is now in your courses. Your progress saves as you go.</p>
          {reference && <p className="mt-4 t-mono t-caption">Payment reference {reference}</p>}
          <Button size="lg" icon={PlayCircle} className="mt-7" onClick={() => navigate(`/learning/${course.id}`)}>Start the course</Button>
        </Card>
      </div>
    );
  }

  const summary = (
    <Card className="overflow-hidden" style={{ borderRadius: 'var(--radius-xl)' }}>
      <div className="relative aspect-[16/9]">
        {course.image
          ? <img src={course.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          : <PhotoImg photo={photoForCategory(course.category)} ratio={0.5625} sizes="(min-width: 1024px) 400px, 100vw" className="absolute inset-0 h-full w-full object-cover" />}
      </div>
      <div className="p-6">
        <p className="t-small t-muted">{course.category}</p>
        <p className="mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 650, lineHeight: 1.2 }}>{course.title}</p>
        <p className="mt-2 t-small t-secondary">{[course.level, formatDuration(course.duration), course.instructor && `with ${course.instructor}`].filter(Boolean).join(', ')}</p>
        <dl className="mt-6 flex flex-col gap-2 pt-5 t-small" style={{ borderTop: '1px solid var(--color-border)' }}>
          <div className="flex justify-between"><dt className="t-secondary">Course price</dt><dd className="num">{formatNaira(priceNgn)}</dd></div>
          <div className="flex justify-between"><dt className="t-secondary">In US dollars</dt><dd className="num t-muted">{formatUSD(course.price)}</dd></div>
          <div className="mt-2 flex justify-between pt-3" style={{ borderTop: '1px solid var(--color-border)', fontWeight: 600, fontSize: 16 }}>
            <dt>Total</dt><dd className="num">{formatNaira(priceNgn)}</dd>
          </div>
        </dl>
      </div>
    </Card>
  );

  return (
    <div className="ui-page">
      <h1 className="t-title">Checkout</h1>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-12">
        <div className="lg:order-1 order-2">
          <fieldset>
            <legend style={{ fontSize: 17, fontWeight: 600 }}>How would you like to pay?</legend>
            <div className="mt-4 flex flex-col gap-3">
              {METHODS.map(({ id, icon: Icon, title, body }) => {
                const selected = method === id;
                return (
                  <label
                    key={id}
                    className="flex cursor-pointer items-center gap-4 px-5 py-4"
                    style={{
                      borderRadius: 'var(--radius-lg)',
                      border: `1px solid ${selected ? 'var(--color-accent)' : 'var(--color-border-strong)'}`,
                      background: selected ? 'var(--color-accent-soft)' : 'var(--color-bg-card)',
                    }}
                  >
                    <input type="radio" name="method" value={id} checked={selected} onChange={() => setMethod(id)} className="ui-check" />
                    <Icon size={20} aria-hidden style={{ color: selected ? 'var(--color-accent)' : 'var(--color-text-muted)' }} />
                    <span className="min-w-0">
                      <span className="block" style={{ fontWeight: 600 }}>{title}</span>
                      <span className="block t-small t-secondary">
                        {id === 'usdt' && walletAddress ? `Wallet ${shortAddress(walletAddress)}` : body}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {needsWallet && (
            <Notice tone="warning" className="mt-4" title="Connect a wallet to pay in USDT" action={<ButtonLink to="/settings" size="sm" variant="secondary">Go to Settings</ButtonLink>}>
              You can connect one in Settings, or pay by card instead.
            </Notice>
          )}
          {status === 'error' && (
            <Notice tone="danger" className="mt-4" title="The payment did not go through">
              Nothing was charged. Check your details and try again, or choose another payment method.
            </Notice>
          )}

          <Button size="lg" block className="mt-6" onClick={pay} loading={status === 'processing'} disabled={needsWallet}>
            Pay {formatNaira(priceNgn)}
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 t-caption">
            <Lock size={13} aria-hidden /> Card payments are processed securely by Paystack.
          </p>
        </div>
        <div className="order-1 lg:order-2">{summary}</div>
      </div>
    </div>
  );
};

export default Checkout;
