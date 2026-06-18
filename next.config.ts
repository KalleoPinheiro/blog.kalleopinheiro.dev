import type { NextConfig } from "next";
import { securityHeaders } from "./src/modules/shared/http/security-headers";

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [
      {
        // Apply the baseline security headers to every route.
        source: "/:path*",
        headers: securityHeaders.map(({ key, value }) => ({ key, value })),
      },
    ];
  },
};

export default nextConfig;
