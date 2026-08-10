/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship raw TypeScript — Next has to compile them.
  transpilePackages: ["@repo/ui", "@repo/store", "@repo/db"],
};

module.exports = nextConfig;
