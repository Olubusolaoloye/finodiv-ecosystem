import React from 'react';
import type { Photo } from '../../lib/images';
import { photoSrcSet, photoUrl } from '../../lib/images';

export const PhotoImg: React.FC<{
  photo: Photo;
  sizes: string;
  ratio?: number;
  eager?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ photo, sizes, ratio, eager, className, style }) => (
  <img
    src={photoUrl(photo.id, 1200, ratio ? Math.round(1200 * ratio) : undefined)}
    srcSet={photoSrcSet(photo.id, ratio)}
    sizes={sizes}
    alt={photo.alt}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    {...(eager ? { fetchPriority: 'high' as const } : {})}
    className={className}
    style={{ background: 'var(--color-bg-deep)', ...style }}
  />
);

const BRAND_PATHS = {
  bnbchain: 'M5.631 3.676 12.001 0l6.367 3.676-2.34 1.358L12 2.716 7.972 5.034l-2.34-1.358Zm12.737 4.636-2.34-1.358L12 9.272 7.972 6.954l-2.34 1.358v2.716l4.026 2.318v4.636L12 19.341l2.341-1.359v-4.636l4.027-2.318V8.312Zm0 7.352v-2.716l-2.34 1.358v2.716l2.34-1.358Zm1.663.96-4.027 2.318v2.717l6.368-3.677V10.63l-2.34 1.358v4.636Zm-2.34-10.63 2.34 1.358v2.716l2.341-1.358V5.994l-2.34-1.358-2.342 1.358ZM9.657 19.926v2.716L12 24l2.341-1.358v-2.716l-2.34 1.358-2.343-1.358Zm-4.027-4.262 2.341 1.358v-2.716l-2.34-1.358v2.716Zm4.027-9.67L12 7.352l2.341-1.358-2.34-1.358-2.343 1.358Zm-5.69 1.358L6.31 5.994 3.968 4.636l-2.34 1.358V8.71l2.34 1.358V7.352Zm0 4.636-2.34-1.358v7.352l6.368 3.677v-2.717l-4.028-2.318v-4.636Z',
  googleplay: 'M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z',
  tether: 'M18.7538 10.5176c0 .6251-2.2379 1.1483-5.2381 1.2812l.0028.0007c-.0848.0064-.5233.0325-1.5012.0325-.7778 0-1.33-.0233-1.5237-.0325-3.0059-.1322-5.2495-.6555-5.2495-1.2819s2.2436-1.149 5.2495-1.2834v2.0442c.1965.0142.7594.0474 1.5372.0474.9334 0 1.4008-.0389 1.4849-.0466V9.2356c2.9994.1337 5.2381.657 5.2381 1.282zm5.19.5466L12.1248 22.389a.1803.1803 0 0 1-.2496 0L.0562 11.0635a.1781.1781 0 0 1-.0382-.2079l4.3762-9.1921a.1767.1767 0 0 1 .1626-.1026h14.8878a.1768.1768 0 0 1 .1612.1032l4.3762 9.1922a.1782.1782 0 0 1-.0382.2079zm-4.478-.4038c0-.8068-2.5515-1.4799-5.9473-1.6369V7.195h4.186V4.4055H6.3076V7.195h4.1852v1.8286c-3.4018.1562-5.9601.83-5.9601 1.6376 0 .8075 2.5583 1.4806 5.9601 1.6376v5.8618h3.025v-5.8639c3.394-.1563 5.948-.8295 5.948-1.6363z',
};

export const BrandIcon: React.FC<{ name: keyof typeof BRAND_PATHS; size?: number; title?: string }> = ({ name, size = 20, title }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title} style={{ fill: 'currentColor', flexShrink: 0 }}>
    <path d={BRAND_PATHS[name]} />
  </svg>
);

export const GooglePlayBadge: React.FC<{ href: string; inverse?: boolean }> = ({ href, inverse }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-3 px-4"
    style={{
      height: 52,
      borderRadius: 'var(--radius-md)',
      background: inverse ? '#FFFFFF' : 'var(--color-text-primary)',
      color: inverse ? '#18152B' : 'var(--color-bg-primary)',
      textDecoration: 'none',
    }}
  >
    <BrandIcon name="googleplay" size={22} />
    <span className="flex flex-col leading-none">
      <span style={{ fontSize: 11, opacity: 0.8 }}>Get it on</span>
      <span style={{ fontSize: 17, fontWeight: 600, marginTop: 3 }}>Google Play</span>
    </span>
  </a>
);
