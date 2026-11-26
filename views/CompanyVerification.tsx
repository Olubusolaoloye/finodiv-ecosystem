import React, { useState } from 'react';
import { Building2, CheckCircle2, FileText, Mail, ShieldCheck } from 'lucide-react';
import { Button, Card, Field, Input, Notice, PageHeader, Select } from '../components/ds';
import { SUPPORT_EMAIL } from '../lib/site';

const EMPTY = { name: '', registration: '', website: '', type: '', city: '', country: 'Nigeria', contact: '' };

const CompanyVerification: React.FC = () => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [agreed, setAgreed] = useState(false);
  const [sent, setSent] = useState(false);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = 'Enter your company’s registered name.';
    if (!form.registration.trim()) next.registration = 'Enter your registration (RC) number.';
    if (!form.type) next.type = 'Choose the type of company.';
    if (!form.contact.trim()) next.contact = 'Enter the name of the person we should contact.';
    if (!agreed) next.agreed = 'Confirm the details are accurate to continue.';
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = [
      `Company name: ${form.name}`,
      `Registration number: ${form.registration}`,
      `Company type: ${form.type}`,
      `Website: ${form.website || 'None'}`,
      `City: ${form.city || 'Not given'}`,
      `Country: ${form.country}`,
      `Contact person: ${form.contact}`,
      '',
      'Documents attached: certificate of incorporation, and ID for the contact person.',
    ].join('\n');
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Company verification: ${form.name}`)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  return (
    <div className="ui-page">
      <PageHeader title="Verify your company" description="Send us your company details so we can confirm who you are before you hire on FINODIV." />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)] lg:gap-12">
        <Card className="p-6 sm:p-8">
          {sent && (
            <Notice tone="success" className="mb-6" title="Your email is ready to send">
              Attach your certificate of incorporation and the contact person’s ID, then send it. We reply within two working days.
            </Notice>
          )}
          <form onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
            <Field label="Registered company name" htmlFor="co-name" error={errors.name} className="sm:col-span-2">
              <Input id="co-name" icon={Building2} value={form.name} onChange={set('name')} autoComplete="organization" aria-invalid={!!errors.name || undefined} />
            </Field>
            <Field label="Registration (RC) number" htmlFor="co-rc" error={errors.registration}>
              <Input id="co-rc" value={form.registration} onChange={set('registration')} aria-invalid={!!errors.registration || undefined} />
            </Field>
            <Field label="Company type" htmlFor="co-type" error={errors.type}>
              <Select id="co-type" value={form.type} onChange={set('type')} aria-invalid={!!errors.type || undefined}>
                <option value="">Choose a type</option>
                <option>Limited company</option>
                <option>Business name</option>
                <option>Non-profit</option>
                <option>DAO or on-chain organisation</option>
              </Select>
            </Field>
            <Field label="Website" htmlFor="co-web" optional className="sm:col-span-2">
              <Input id="co-web" type="url" inputMode="url" value={form.website} onChange={set('website')} placeholder="https://" />
            </Field>
            <Field label="City" htmlFor="co-city" optional>
              <Input id="co-city" value={form.city} onChange={set('city')} autoComplete="address-level2" />
            </Field>
            <Field label="Country" htmlFor="co-country">
              <Input id="co-country" value={form.country} onChange={set('country')} autoComplete="country-name" />
            </Field>
            <Field label="Contact person" htmlFor="co-contact" error={errors.contact} className="sm:col-span-2">
              <Input id="co-contact" value={form.contact} onChange={set('contact')} autoComplete="name" aria-invalid={!!errors.contact || undefined} />
            </Field>
            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-start gap-3 t-small t-secondary">
                <input type="checkbox" className="ui-check mt-0.5" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
                I confirm these details are accurate and I am allowed to act for this company.
              </label>
              {errors.agreed && <p className="ui-error">{errors.agreed}</p>}
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" icon={Mail}>Email details for review</Button>
            </div>
          </form>
        </Card>

        <aside className="flex flex-col gap-4">
          <Card className="p-6">
            <p style={{ fontWeight: 600 }}>What happens next</p>
            <ol className="mt-4 flex flex-col gap-4">
              {[
                { icon: Mail, text: 'Your email app opens with your details filled in.' },
                { icon: FileText, text: 'Attach your certificate of incorporation and an ID for the contact person.' },
                { icon: ShieldCheck, text: 'We check the documents and reply within two working days.' },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3 t-small t-secondary">
                  <Icon size={18} aria-hidden style={{ color: 'var(--color-accent)', flexShrink: 0, marginTop: 1 }} />
                  {text}
                </li>
              ))}
            </ol>
          </Card>
          <p className="flex items-start gap-2 t-caption">
            <CheckCircle2 size={14} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />
            You can post roles while verification is in progress.
          </p>
        </aside>
      </div>
    </div>
  );
};

export default CompanyVerification;
