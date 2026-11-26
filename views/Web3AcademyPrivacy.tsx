import React from 'react';
import { Link } from 'react-router-dom';
import { SUPPORT_EMAIL } from '../lib/site';

const Web3AcademyPrivacy: React.FC = () => (
  <article className="ui-container py-14 sm:py-20">
    <div style={{ maxWidth: '68ch' }}>
      <p className="t-small t-muted">Web3 Academy mobile app</p>
      <h1 className="t-h1 mt-2">Privacy policy</h1>
      <p className="mt-3 t-caption">Last updated 9 October 2026</p>

      <p className="mt-10" style={{ fontSize: 19, lineHeight: 1.6, fontWeight: 500 }}>
        Web3 Academy does not collect, store, or share any personal information.
      </p>

      <div className="ui-prose mt-6">
        <h2>What we don't do</h2>
        <p>
          The app has no accounts, no sign-in, and no analytics, advertising, or tracking software of any kind. We cannot
          identify you and we do not build a profile of you.
        </p>

        <h2>Data stored on your device</h2>
        <p>
          Your learning progress (completed lessons, mastered terms, quiz results, XP, streaks and badges) is stored only on
          your device. It is never transmitted to us. Uninstalling the app or using "Reset all progress" in Profile erases
          it permanently. We cannot recover or access it.
        </p>

        <h2>Network requests</h2>
        <p>
          The app downloads lesson and reference content from our content server (Supabase) so material stays current.
          These requests only fetch content; they send no information about you. Like any internet service, our provider's
          servers process your device's IP address to deliver the response. We do not use it to identify you.
        </p>

        <h2>Links to other sites</h2>
        <p>
          Tapping a project or app link opens it in your browser. Those sites have their own privacy policies and we are
          not responsible for them.
        </p>

        <h2>Children</h2>
        <p>The app is not directed at children under 13 and collects no data from anyone.</p>

        <h2>Changes</h2>
        <p>We'll update this page and its date if this ever changes.</p>

        <h2>Contact</h2>
        <p><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>

        <p className="t-caption" style={{ marginTop: 48 }}>
          This privacy policy applies solely to the Web3 Academy mobile app available on Google Play. For the FINODIV
          platform privacy policy, visit <Link to="/">finodiv.com</Link>.
        </p>
      </div>
    </div>
  </article>
);

export default Web3AcademyPrivacy;
