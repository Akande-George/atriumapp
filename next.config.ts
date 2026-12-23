import type { NextConfig } from "next";
import { localAddresses } from "./src/lib/local-network";

const isDev = process.env.NODE_ENV === "development";

/** Everything comes from our own address. Next.js puts small scripts and styles in the page, so "unsafe-inline" is needed. */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // "blob:" and "data:" are for looking at a photo before it is uploaded.
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Record ids in our addresses are not sent to other sites, such as WhatsApp.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets a phone on the same Wi-Fi use the app while developing, to try the QR code.
  allowedDevOrigins: isDev ? localAddresses() : [],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Uploaded files and PDFs set a stricter policy of their own.
      { source: "/((?!files/).*)", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }] },
    ];
  },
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
