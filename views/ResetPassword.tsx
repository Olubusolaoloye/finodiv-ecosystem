import React from 'react';
import { Mail } from 'lucide-react';
import { ButtonAnchor, ButtonLink, Card } from '../components/ds';
import { mailto, SUPPORT_EMAIL } from '../lib/site';

const ResetPassword: React.FC = () => (
  <div className="ui-container flex justify-center py-14 sm:py-20">
    <Card className="w-full max-w-md p-7 sm:p-9" style={{ borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-md)' }}>
      <h1 className="t-h2" style={{ fontSize: 30 }}>Reset your password</h1>
      <p className="mt-3 t-secondary">
        Password resets are handled by our support team. Email us from the address you signed up with and we will
        reset it for you, usually within a working day.
      </p>
      <ButtonAnchor className="mt-7" block size="lg" icon={Mail} href={mailto('Password reset request')}>
        Email {SUPPORT_EMAIL}
      </ButtonAnchor>
      <ButtonLink className="mt-3" block variant="ghost" to="/login">Back to log in</ButtonLink>
    </Card>
  </div>
);

export default ResetPassword;
