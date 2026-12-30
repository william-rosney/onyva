import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // The Docker image only needs the files that the server uses.
  output: "standalone",
  // Upgrades are planned as tickets, not suggested to agents in the middle of other work.
  experimental: { agentUpgrade: false },
};

export default createNextIntlPlugin()(nextConfig);
