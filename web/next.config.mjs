/** @type {import('next').NextConfig} */
// dev/e2e/build 使用独立产物目录，避免互相覆盖
const isDev = process.argv.includes("dev");
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.WL_DIST_DIR ?? (isDev ? ".next-dev" : ".next"),
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
};

export default nextConfig;
