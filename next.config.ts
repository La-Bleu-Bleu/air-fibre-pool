import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The MyDialog home (with 5G Boosters and Games) is the static page public/mydialog/index.html, served at /.
  // The proxy runs first, so signed-out visitors still go to /login. Old /mydialog links land on /.
  redirects() {
    return [
      { source: "/mydialog", destination: "/", permanent: false },
      { source: "/mydialog/index.html", destination: "/", permanent: false },
    ];
  },
  rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/mydialog/index.html" }], afterFiles: [], fallback: [] };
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
