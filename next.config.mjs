/** @satisfies {import('next').NextConfig} */
const nextConfig = {
  // Avoid Next's URL normalization for ordinary homepage redirects.
  skipProxyUrlNormalize: true,
  experimental: {
    useTypeScriptCli: true,
  },
  async redirects() {
    return ["reddit", "curious", "docus"].map((category) => ({
      source: `/${category}/:videoId?`,
      destination: "/",
      permanent: true,
    }));
  },
  // Every <Image> is unoptimized; this also keeps /_next/image closed, so it
  // cannot proxy arbitrary images on our domain and bill.
  images: { unoptimized: true },
};

export default nextConfig;
