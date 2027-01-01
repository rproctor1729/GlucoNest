// One policy for the Next.js server and Cloudflare's static asset host.
export function securityHeaders(development = false) {
  const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(development ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ...(!development ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
  ];
}

export const imageCacheHeaders = [
  { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
];

export const serviceWorkerCacheHeaders = [
  { key: 'Cache-Control', value: 'no-cache' },
];

export function cloudflareHeaders() {
  return [
    ['/*', securityHeaders()],
    ['/images/*', imageCacheHeaders],
    ['/sw.js', serviceWorkerCacheHeaders],
  ].map(([path, headers]) => [path, ...headers.map(({ key, value }) => `  ${key}: ${value}`)].join('\n')).join('\n\n') + '\n';
}
