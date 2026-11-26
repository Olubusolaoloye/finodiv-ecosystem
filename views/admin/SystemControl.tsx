import React, { useEffect, useState } from 'react';
import { useQuery } from 'convex/react';
import type { LucideIcon } from 'lucide-react';
import { LogIn, UserPlus, Wrench } from 'lucide-react';
import { api as convexApi } from '../../convex/_generated/api';
import { convex } from '../../services/convex';
import { errorMessage } from '../../services/errors';
import { sessionToken } from '../../services/session';
import { Button, Card, Field, Input, Notice, PageHeader, Skeleton, Textarea } from '../../components/ds';

interface Form {
  maintenanceMode: boolean;
  allowSignups: boolean;
  allowLogins: boolean;
  siteName: string;
  supportEmail: string;
  announcement: string;
}

const DEFAULTS: Form = {
  maintenanceMode: false,
  allowSignups: true,
  allowLogins: true,
  siteName: 'FINODIV',
  supportEmail: 'devolufinodiv@gmail.com',
  announcement: '',
};

const Switch: React.FC<{ id: string; checked: boolean; onChange: (next: boolean) => void; labelledBy: string; describedBy: string }> = ({
  id, checked, onChange, labelledBy, describedBy,
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-labelledby={labelledBy}
    aria-describedby={describedBy}
    className="ui-switch"
    onClick={() => onChange(!checked)}
  >
    <span aria-hidden />
  </button>
);

const SwitchRow: React.FC<{
  id: string; icon: LucideIcon; title: string; description: string; status: string; checked: boolean; onChange: (next: boolean) => void; warn?: boolean; first?: boolean;
}> = ({ id, icon: Icon, title, description, status, checked, onChange, warn, first }) => (
  <li className="flex items-start gap-4 px-5 py-4" style={first ? undefined : { borderTop: '1px solid var(--color-border)' }}>
    <span
      className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center"
      style={{ borderRadius: 'var(--radius-md)', background: warn ? 'var(--color-warning-soft)' : 'var(--color-bg-deep)', color: warn ? 'var(--color-warning)' : 'var(--color-text-muted)' }}
    >
      <Icon size={18} aria-hidden />
    </span>
    <div className="min-w-0 flex-1">
      <p id={`${id}-label`} style={{ fontWeight: 600 }}>{title}</p>
      <p id={`${id}-desc`} className="t-small t-secondary">{description}</p>
    </div>
    <div className="flex shrink-0 items-center gap-3">
      <span className="hidden t-small t-muted sm:inline" aria-hidden>{status}</span>
      <Switch id={id} checked={checked} onChange={onChange} labelledBy={`${id}-label`} describedBy={`${id}-desc`} />
    </div>
  </li>
);

const SystemControl: React.FC = () => {
  const server = useQuery(convexApi.settings.get);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const stored: Form = server
    ? {
        maintenanceMode: server.maintenanceMode,
        allowSignups: server.allowSignups,
        allowLogins: server.allowLogins,
        siteName: server.siteName,
        supportEmail: server.supportEmail,
        announcement: server.announcement ?? '',
      }
    : DEFAULTS;

  // Start from what is saved on the server once it has loaded.
  useEffect(() => {
    if (server !== undefined && form === null) setForm(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server]);

  const patch = (p: Partial<Form>) => { setForm(f => (f ? { ...f, ...p } : f)); setSaved(false); setError(''); };
  const changed = !!form && JSON.stringify(form) !== JSON.stringify(stored);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError('');
    try {
      await convex.mutation(convexApi.settings.update, { sessionToken: sessionToken(), ...form });
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'The settings were not saved. Try again.'));
    }
    setSaving(false);
  };

  if (!form) {
    return (
      <div className="ui-page">
        <PageHeader title="Platform settings" description="Access switches and the details people see across FINODIV." />
        <div className="flex flex-col gap-4"><Skeleton className="h-52" style={{ borderRadius: 'var(--radius-lg)' }} /><Skeleton className="h-60" style={{ borderRadius: 'var(--radius-lg)' }} /></div>
      </div>
    );
  }

  return (
    <div className="ui-page">
      <PageHeader title="Platform settings" description="Access switches and the details people see across FINODIV. Changes apply to everyone as soon as you save." />

      <form onSubmit={save} className="flex flex-col gap-8">
        <section aria-labelledby="access-heading">
          <h2 id="access-heading" className="mb-3" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Access</h2>
          <Card>
            <ul>
              <SwitchRow
                first
                id="maintenance"
                icon={Wrench}
                title="Maintenance mode"
                description="Shows a maintenance screen to everyone except admins. Admins can still log in."
                status={form.maintenanceMode ? 'On' : 'Off'}
                checked={form.maintenanceMode}
                onChange={v => patch({ maintenanceMode: v })}
                warn={form.maintenanceMode}
              />
              <SwitchRow
                id="signups"
                icon={UserPlus}
                title="New sign-ups"
                description="Lets new people create an account."
                status={form.allowSignups ? 'Open' : 'Paused'}
                checked={form.allowSignups}
                onChange={v => patch({ allowSignups: v })}
                warn={!form.allowSignups}
              />
              <SwitchRow
                id="logins"
                icon={LogIn}
                title="Logins"
                description="Lets members log in. Admins can always log in, and people already logged in stay in."
                status={form.allowLogins ? 'Open' : 'Locked'}
                checked={form.allowLogins}
                onChange={v => patch({ allowLogins: v })}
                warn={!form.allowLogins}
              />
            </ul>
          </Card>
        </section>

        <section aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-3" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Details</h2>
          <Card className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <Field label="Platform name" htmlFor="site-name">
              <Input id="site-name" value={form.siteName} onChange={e => patch({ siteName: e.target.value })} maxLength={60} />
            </Field>
            <Field label="Support email" htmlFor="support-email">
              <Input id="support-email" type="email" value={form.supportEmail} onChange={e => patch({ supportEmail: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Announcement" htmlFor="announcement" optional hint="Shown in a bar at the top of every signed-in page until each person dismisses it." className="sm:col-span-2">
              <Textarea id="announcement" rows={2} value={form.announcement} onChange={e => patch({ announcement: e.target.value })} maxLength={240} placeholder="Live Solidity Q&A this Friday at 6pm WAT" />
            </Field>
          </Card>
        </section>

        {error && <Notice tone="danger">{error}</Notice>}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving} disabled={!changed}>Save settings</Button>
          <Button variant="ghost" onClick={() => { setForm(stored); setSaved(false); setError(''); }} disabled={!changed || saving}>Discard changes</Button>
          {saved && !changed && <span className="t-small" role="status" style={{ color: 'var(--color-success)' }}>Saved.</span>}
        </div>
      </form>
    </div>
  );
};

export default SystemControl;
