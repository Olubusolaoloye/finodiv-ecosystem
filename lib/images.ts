export interface Photo { id: string; alt: string }

export const PHOTOS = {
  hero: { id: '1765650114706-6f71e3cc904a', alt: 'A learner taking notes beside her laptop at a wooden table' },
  learnAnywhere: { id: '1612831197630-ba9be548f9a9', alt: 'A learner working on a laptop at home' },
  community: { id: '1655720348590-c739c860beed', alt: 'Friends working on laptops together outdoors' },
  closing: { id: '1612831199117-a3aa88c5badc', alt: 'A learner working on her laptop at home' },
  employers: { id: '1573164574572-cb89e39749b4', alt: 'A team meeting around a long table with laptops' },
  educators: { id: '1744809482817-9a9d4fc280af', alt: 'A teacher explaining a lesson to a group of students' },
  teams: { id: '1655720357872-ce227e4164ba', alt: 'Three colleagues talking through work around a laptop' },
  teens: { id: '1653566031285-8e198bca09d5', alt: 'A young learner concentrating on her laptop' },
  lesson: { id: '1730130054404-c2bd8e7038c2', alt: 'A developer wearing headphones with code on screen' },
} satisfies Record<string, Photo>;

const CATEGORY_PHOTOS: Record<string, Photo> = {
  'Smart Contracts': { id: '1531482615713-2afd69097998', alt: 'Two developers reviewing code together' },
  Security: { id: '1730130054404-c2bd8e7038c2', alt: 'A developer reviewing code across two screens' },
  DeFi: { id: '1739271933163-8dcc7c8e8a3e', alt: 'A woman checking an app on her phone' },
  Marketing: { id: '1573496782432-8690d8148c46', alt: 'A woman smiling at something on her phone' },
};

const FALLBACK_COURSE_PHOTO: Photo = { id: '1541178735493-479c1a27ed24', alt: 'A learner working on a laptop' };

export const photoForCategory = (category?: string): Photo =>
  (category && CATEGORY_PHOTOS[category]) || FALLBACK_COURSE_PHOTO;

export const photoUrl = (id: string, width: number, height?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}${height ? `&h=${height}` : ''}&q=75`;

export const photoSrcSet = (id: string, ratio?: number, widths = [480, 800, 1200, 1600]) =>
  widths.map(w => `${photoUrl(id, w, ratio ? Math.round(w * ratio) : undefined)} ${w}w`).join(', ');
