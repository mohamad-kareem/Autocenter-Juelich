/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,

  // PDF renderer runs as a normal Node package on the server (contract PDFs)
  serverExternalPackages: ["@react-pdf/renderer"],

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.classistatic.de",
        pathname: "/api/v1/**",
      },
    ],
  },
};

export default nextConfig;
