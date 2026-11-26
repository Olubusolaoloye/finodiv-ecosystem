import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Check, Copy, Download, ExternalLink, Wallet } from 'lucide-react';
import { api } from '../services/backend';
import { convex } from '../services/convex';
import { api as convexApi } from '../convex/_generated/api';
import { CertificateNFT } from '../types';
import { Badge, Button, ButtonLink, Card, EmptyState, IconButton, Notice, PageHeader, SectionHeader, Skeleton } from '../components/ds';
import { formatDate, shortAddress } from '../lib/format';

interface CertificatesProps { userId: string; walletAddress: string | null }
interface Completed { courseId: string; title: string }

const BSC_TX = 'https://bscscan.com/tx/';

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function printCertificate(name: string, course: string, issued: string, txHash?: string) {
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(course)} certificate</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Geist:wght@400..600&family=Geist+Mono&display=swap" rel="stylesheet">
<style>
@page { size: A4 landscape; margin: 0; }
body { margin: 0; font-family: Geist, system-ui, sans-serif; color: #18152B; background: #fff; }
.sheet { box-sizing: border-box; width: 297mm; height: 210mm; padding: 18mm; }
.frame { box-sizing: border-box; height: 100%; border: 1.5px solid #18152B; outline: 1px solid #18152B; outline-offset: -7mm; padding: 22mm 24mm; display: flex; flex-direction: column; }
.brand { font-family: 'Bricolage Grotesque'; font-weight: 750; letter-spacing: .02em; font-size: 15pt; color: #6D28D9; }
.kicker { margin-top: 18mm; font-size: 12pt; color: #6B6782; }
.name { font-family: 'Bricolage Grotesque'; font-weight: 700; font-size: 40pt; letter-spacing: -.02em; margin: 4mm 0 0; }
.course { font-family: 'Bricolage Grotesque'; font-weight: 650; font-size: 22pt; margin-top: 3mm; }
.meta { margin-top: auto; display: flex; justify-content: space-between; font-size: 10.5pt; color: #3F3B55; }
.mono { font-family: 'Geist Mono', monospace; font-size: 9.5pt; }
</style></head><body><div class="sheet"><div class="frame">
<div class="brand">FINODIV</div>
<div class="kicker">This certifies that</div>
<div class="name">${escapeHtml(name)}</div>
<div class="kicker" style="margin-top:6mm">has completed the course</div>
<div class="course">${escapeHtml(course)}</div>
<div class="meta"><div>Issued ${escapeHtml(issued)}</div>${txHash ? `<div class="mono">Transaction ${escapeHtml(txHash)}</div>` : ''}</div>
</div></div><script>document.fonts.ready.then(function(){ setTimeout(function(){ window.print(); }, 200); });</script></body></html>`);
  win.document.close();
}

const CertificateCard: React.FC<{ cert: CertificateNFT; title: string; name: string }> = ({ cert, title, name }) => {
  const [copied, setCopied] = useState(false);
  const issued = cert.issuedAt ? formatDate(cert.issuedAt) : '';

  const copyTx = async () => {
    if (!cert.txHash) return;
    await navigator.clipboard.writeText(cert.txHash);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="m-3 flex flex-1 flex-col px-6 py-7" style={{ border: '1px solid var(--color-border-strong)', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-primary)' }}>
        <div className="flex items-start justify-between gap-3">
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 750, fontSize: 14, letterSpacing: '0.02em', color: 'var(--color-accent-ink)' }}>FINODIV</span>
          {cert.status === 'minted'
            ? <Badge tone="success" icon={Check}>On-chain</Badge>
            : <Badge tone="warning">Minting</Badge>}
        </div>
        <p className="mt-6 t-caption">Certificate of completion</p>
        <p className="mt-1" style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 650, lineHeight: 1.2, letterSpacing: '-0.015em' }}>{title}</p>
        {name && <p className="mt-2 t-small t-secondary">Awarded to {name}</p>}
        <div className="mt-auto pt-6 t-caption">
          {issued && <p>Issued {issued}</p>}
          {cert.walletAddress && <p className="t-mono mt-0.5">Wallet {shortAddress(cert.walletAddress)}</p>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-4 pt-1">
        {cert.status === 'minted' && cert.txHash ? (
          <a href={`${BSC_TX}${cert.txHash}`} target="_blank" rel="noopener noreferrer" className="ui-link inline-flex items-center gap-1.5 t-small">
            View on BscScan <ExternalLink size={14} aria-hidden />
          </a>
        ) : (
          <span className="t-caption">We update this once the mint confirms.</span>
        )}
        <div className="flex items-center gap-1">
          {cert.txHash && <IconButton icon={copied ? Check : Copy} label={copied ? 'Copied' : 'Copy transaction hash'} onClick={copyTx} />}
          <IconButton icon={Download} label="Print or save as PDF" onClick={() => printCertificate(name || 'FINODIV learner', title, issued || formatDate(Date.now()), cert.txHash)} />
        </div>
      </div>
    </Card>
  );
};

const Certificates: React.FC<CertificatesProps> = ({ userId, walletAddress }) => {
  const [completed, setCompleted] = useState<Completed[] | null>(null);
  const [certs, setCerts] = useState<CertificateNFT[]>([]);
  const [name, setName] = useState('');
  const [claiming, setClaiming] = useState<string | null>(null);

  const load = async () => {
    const [enrollments, certData, profile] = await Promise.all([
      api.getEnrollments(userId),
      api.getCertificates(userId),
      convex.query(convexApi.profiles.getByUserId, { userId }).catch(() => null),
    ]);
    setCompleted(enrollments.filter(e => e.progress >= 100).map(e => ({ courseId: e.courseId, title: e.course?.title ?? 'Course' })));
    setCerts(certData);
    setName(profile?.name ?? '');
  };

  useEffect(() => { load(); }, [userId]);

  const claim = async (courseId: string) => {
    if (!walletAddress) return;
    setClaiming(courseId);
    await api.requestMint(userId, courseId, walletAddress);
    await load();
    setClaiming(null);
  };

  const claimedIds = new Set(certs.filter(c => c.status !== 'unclaimed').map(c => c.courseId));
  const ready = (completed ?? []).filter(c => !claimedIds.has(c.courseId));
  const issued = certs.filter(c => c.status !== 'unclaimed');
  const titleFor = (courseId: string) => completed?.find(c => c.courseId === courseId)?.title ?? 'Course certificate';

  return (
    <div className="ui-page">
      <PageHeader
        title="Certificates"
        description="Finish a course to claim its certificate to your wallet as an NFT. Anyone you share it with can check it on BNB Chain."
      />

      {completed === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-64" style={{ borderRadius: 'var(--radius-lg)' }} />)}
        </div>
      ) : ready.length === 0 && issued.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No certificates yet"
          description="When you finish every lesson in a course, its certificate appears here ready to claim."
          action={<ButtonLink to="/dashboard" variant="secondary">Go to my courses</ButtonLink>}
        />
      ) : (
        <>
          {ready.length > 0 && (
            <section className="mb-12" aria-labelledby="ready-heading">
              <SectionHeader title={<span id="ready-heading">Ready to claim</span>} description="Claiming mints the certificate to the wallet connected to your account." />
              {!walletAddress && (
                <Notice
                  tone="warning"
                  className="mb-4"
                  title="Connect a wallet to claim"
                  action={<ButtonLink to="/settings" size="sm" variant="secondary" icon={Wallet}>Connect wallet</ButtonLink>}
                >
                  Certificates are minted to a crypto wallet you control. Connect one in Settings, then come back here.
                </Notice>
              )}
              <Card>
                <ul>
                  {ready.map((c, i) => (
                    <li key={c.courseId} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4" style={{ borderTop: i ? '1px solid var(--color-border)' : undefined }}>
                      <div className="flex min-w-0 items-center gap-3">
                        <Award size={20} aria-hidden style={{ color: 'var(--color-accent)' }} />
                        <p className="truncate" style={{ fontWeight: 600 }}>{c.title}</p>
                      </div>
                      <Button size="sm" onClick={() => claim(c.courseId)} loading={claiming === c.courseId} disabled={!walletAddress}>
                        Claim certificate
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}

          {issued.length > 0 && (
            <section aria-labelledby="issued-heading">
              <SectionHeader title={<span id="issued-heading">Your certificates</span>} />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {issued.map(cert => <CertificateCard key={cert.id} cert={cert} title={titleFor(cert.courseId)} name={name} />)}
              </div>
            </section>
          )}
        </>
      )}

      <p className="mt-12 t-caption">
        Wallet connected: {walletAddress ? <span className="t-mono">{shortAddress(walletAddress)}</span> : 'none'}.{' '}
        <Link to="/settings" className="ui-link">Manage in Settings</Link>
      </p>
    </div>
  );
};

export default Certificates;
