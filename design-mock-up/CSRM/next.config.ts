import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Design mock-up only: no images are optimised and nothing is deployed.
  images: { unoptimized: true },
  agentRules: false,
  devIndicators: false,
};

export default nextConfig;
