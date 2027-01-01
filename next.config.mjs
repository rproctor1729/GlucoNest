import { securityHeaders, imageCacheHeaders, serviceWorkerCacheHeaders } from './security-headers.mjs';

const workerExport = process.env.GLUCONEST_WORKER_BUILD === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: workerExport
    // The Worker serves bundled local images directly; there is no Next image API.
    ? { unoptimized: true }
    : { formats: ['image/avif', 'image/webp'] },
  // Preview servers must not overwrite the user's running development chunks.
  distDir: process.env.NODE_ENV === 'development'
    ? (process.env.GLUCONEST_PREVIEW === '1' ? '.next-preview' : '.next-dev')
    : '.next',
  eslint: {
    ignoreDuringBuilds: true,
  },
  ...(workerExport ? {
    output: 'export',
    // Static export does not execute Next.js headers(). build-worker.mjs writes
    // the equivalent policy into out/_headers for Cloudflare instead.
  } : {
    async headers() {
      return [
        { source: '/images/:path*', headers: imageCacheHeaders },
        { source: '/sw.js', headers: serviceWorkerCacheHeaders },
        { source: '/:path*', headers: securityHeaders(process.env.NODE_ENV === 'development') },
      ];
    },
  }),
};

export default nextConfig;
