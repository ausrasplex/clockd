import type { NextConfig } from "next"

// Security headers on every page (as in Docket). The development server also needs eval (hot reload) and a WebSocket.
const dev = process.env.NODE_ENV !== "production"
const csp = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  // 'unsafe-inline' covers the small script in layout.tsx that applies light or dark before the page is drawn
  "script-src 'self' 'unsafe-inline'" + (dev ? " 'unsafe-eval'" : ""),
  "connect-src 'self'" + (dev ? " ws: wss:" : ""),
  "object-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ")

const nextConfig: NextConfig = {
  // the Docker image builds a standalone server; a plain `npm run build && npm start` doesn't need it
  output: process.env.CLOCKD_STANDALONE ? "standalone" : undefined,
  // the timesheet PDF loads its fonts by path
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-*-normal.woff", "./docs/pdf-layouts.md"],
    // reading receipts: Tesseract's worker, its WebAssembly core and the English data (loaded by path, so tracing can't see them)
    // its worker thread requires these by name too, so they're listed (missing ones crash the worker and the upload hangs)
    "/api/receipts/**": [
      "./node_modules/tesseract.js/src/**",
      "./node_modules/tesseract.js/package.json",
      "./node_modules/{bmp-js,idb-keyval,is-url,node-fetch,regenerator-runtime,wasm-feature-detect,zlibjs,whatwg-url,tr46,webidl-conversions}/**",
      "./node_modules/tesseract.js-core/*.js",
      "./node_modules/tesseract.js-core/*.wasm",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**",
    ],
  },
  // react-pdf lays out the PDF; it's left to Node, with its layout engine's WebAssembly
  // receipts: Tesseract runs in a worker thread and sharp is native, so both stay plain Node packages
  serverExternalPackages: ["@react-pdf/renderer", "tesseract.js", "sharp", "archiver", "unpdf", "heic-convert"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]
  },
}

export default nextConfig
