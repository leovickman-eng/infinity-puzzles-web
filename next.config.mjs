import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      {
        // Everything on the bare domain goes to www, except Shopify's consent
        // endpoint: the Customer Privacy API posts there, and a redirect breaks it.
        source: '/:path((?!api/unstable/graphql\\.json).*)',
        has: [{ type: 'host', value: 'infinity-puzzle.com' }],
        destination: 'https://www.infinity-puzzle.com/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/WILD_stopmotion/:path*',
        headers: [
          { key: 'Accept-Ranges', value: 'bytes' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/dk3ftfygx/**',
      },
      {
        protocol: 'https',
        hostname: 'cdn.shopify.com',
      },
    ],
  },
};

export default withNextIntl(nextConfig);
