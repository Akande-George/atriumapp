import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The PDF code opens these by name, so a deploy must be told to bring them.
  outputFileTracingIncludes: {
    "/files/reports/**": ["./assets/fonts/*.ttf"],
  },
  experimental: {
    authInterrupts: true,
    // Lesson files can be 4 MB. The default is 1 MB.
    serverActions: { bodySizeLimit: "5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
