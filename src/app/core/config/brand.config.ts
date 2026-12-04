/**
 * Uygulama adı ve özel geometric SVG logo yapılandırması.
 * İsim ve logo değiştiğinde yalnızca bu dosya güncellenir.
 */
export const BRAND_CONFIG = {
  appName: 'Kare',
  tagline: 'Plan & Not Alanı',
  logoViewBox: '0 0 28 28',
  logoRects: [
    { x: 3, y: 3, width: 10, height: 10, rx: 3, opacity: 1 },
    { x: 15, y: 3, width: 10, height: 10, rx: 3, opacity: 0.45 },
    { x: 3, y: 15, width: 10, height: 10, rx: 3, opacity: 0.45 },
    { x: 15, y: 15, width: 10, height: 10, rx: 5, opacity: 1 },
  ],
} as const;
