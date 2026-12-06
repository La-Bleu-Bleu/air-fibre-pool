import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The MyDialog host app (5G Boosters, Games) is static files in public/mydialog. Folders don't serve
  // their index.html on their own, and the page loads Games by a relative path, so send people to the file.
  redirects() {
    return [{ source: "/mydialog", destination: "/mydialog/index.html", permanent: false }];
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
