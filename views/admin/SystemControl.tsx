import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from 'convex/react';
import type { LucideIcon } from 'lucide-react';
import { LogIn, UserPlus, Wrench } from 'lucide-react';
import { SystemSettings } from '../../types';
import { api as convexApi } from '../../convex/_generated/api';
import { Button, Card, Field, Input, Notice, PageHeader, Textarea } from '../../components/ds';

interface Props {
  settings: SystemSettings;
  onUpdate: (s: SystemSettings) => void;
}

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

const SystemControl: React.FC<Props> = ({ settings, onUpdate }) => {
  const server = useQuery(convexApi.settings.get);
  const [local, setLocal] = useState<SystemSettings>(settings);
  const [applied, setApplied] = useState(false);
  const seeded = useRef(false);

  // Start from the values stored on the server, when there are any.
  useEffect(() => {
    if (seeded.current || !server) return;
    seeded.current = true;
    setLocal({
      maintenanceMode: server.maintenanceMode,
      allowSignups: server.allowSignups,
      allowLogins: server.allowLogins,
      siteName: server.siteName,
      supportEmail: server.supportEmail,
      announcement: server.announcement ?? '',
    });
  }, [server]);

  const patch = (p: Partial<SystemSettings>) => { setLocal(s => ({ ...s, ...p })); setApplied(false); };

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate(local);
    setApplied(true);
  };

  return (
    <div className="ui-page">
      <PageHeader title="Platform settings" description="Access switches and the details people see across FINODIV." />

      <Notice tone="warning" className="mb-8" title="These settings are not saved to the server yet">
        Applying them changes this browser session only, so other people keep seeing the platform as it is.
        Saving them for everyone needs a server action that checks the person is an admin.
      </Notice>

      <form onSubmit={apply} className="flex flex-col gap-8">
        <section aria-labelledby="access-heading">
          <h2 id="access-heading" className="mb-3" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Access</h2>
          <Card>
            <ul>
              <SwitchRow
                first
                id="maintenance"
                icon={Wrench}
                title="Maintenance mode"
                description="Shows a maintenance screen to everyone except admins."
                status={local.maintenanceMode ? 'On' : 'Off'}
                checked={local.maintenanceMode}
                onChange={v => patch({ maintenanceMode: v })}
                warn={local.maintenanceMode}
              />
              <SwitchRow
                id="signups"
                icon={UserPlus}
                title="New sign-ups"
                description="Lets new people create an account."
                status={local.allowSignups ? 'Open' : 'Paused'}
                checked={local.allowSignups}
                onChange={v => patch({ allowSignups: v })}
                warn={!local.allowSignups}
              />
              <SwitchRow
                id="logins"
                icon={LogIn}
                title="Logins"
                description="Lets existing members log in. People already logged in stay in until they log out."
                status={local.allowLogins ? 'Open' : 'Locked'}
                checked={local.allowLogins}
                onChange={v => patch({ allowLogins: v })}
                warn={!local.allowLogins}
              />
            </ul>
          </Card>
        </section>

        <section aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-3" style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600 }}>Details</h2>
          <Card className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <Field label="Platform name" htmlFor="site-name">
              <Input id="site-name" value={local.siteName} onChange={e => patch({ siteName: e.target.value })} maxLength={60} />
            </Field>
            <Field label="Support email" htmlFor="support-email">
              <Input id="support-email" type="email" value={local.supportEmail} onChange={e => patch({ supportEmail: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Announcement" htmlFor="announcement" optional hint="A short message for the top of every dashboard." className="sm:col-span-2">
              <Textarea id="announcement" rows={2} value={local.announcement ?? ''} onChange={e => patch({ announcement: e.target.value })} maxLength={240} placeholder="Live Solidity Q&A this Friday at 6pm WAT" />
            </Field>
          </Card>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">Apply to this session</Button>
          <Button variant="ghost" onClick={() => { setLocal(settings); setApplied(false); }}>Reset</Button>
          {applied && <span className="t-small" role="status" style={{ color: 'var(--color-success)' }}>Applied to this session.</span>}
        </div>
      </form>
    </div>
  );
};

export default SystemControl;
