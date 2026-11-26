import React, { useId } from 'react';

interface LogoProps {
  className?: string;
  size?: number;
}

const Logo: React.FC<LogoProps> = ({ className, size }) => {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      width={size}
      height={size}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="26" fill={`url(#${gradientId})`} />
      <ellipse cx="54" cy="36" rx="22" ry="9" fill="white" transform="rotate(-35 54 36)" />
      <ellipse cx="47" cy="53" rx="17" ry="7" fill="white" transform="rotate(-35 47 53)" />
      <ellipse cx="40" cy="68" rx="11" ry="4.5" fill="white" transform="rotate(-35 40 68)" />
    </svg>
  );
};

export const Wordmark: React.FC<{ size?: number; className?: string; inverse?: boolean }> = ({ size = 30, className, inverse }) => (
  <span className={`inline-flex items-center gap-2.5 ${className ?? ''}`}>
    <Logo size={size} />
    <span
      style={{
        fontFamily: 'var(--font-display)',
        fontWeight: 750,
        fontSize: Math.round(size * 0.62),
        letterSpacing: '0.01em',
        color: inverse ? '#FFFFFF' : 'var(--color-text-primary)',
      }}
    >
      FINODIV
    </span>
  </span>
);

export default Logo;
