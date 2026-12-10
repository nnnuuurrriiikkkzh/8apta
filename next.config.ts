import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.JOBHUB_BACKEND_TEST === "true" ? ".next-backend-test" : ".next",
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
