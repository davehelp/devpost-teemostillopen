import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Self-contained Node server in .next/standalone, built in CI and shipped to the host.
  output: "standalone",
  // GRID starter data is read from disk at runtime and is licensed: never bundle it into the build output.
  outputFileTracingExcludes: {
    "*": ["./.grid-data/**/*"],
    "next-server": ["./.grid-data/**/*"],
  },
};

export default nextConfig;
