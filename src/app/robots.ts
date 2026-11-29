import type { MetadataRoute } from "next";
import { appConfig } from "@/lib/config";

const BASE = appConfig.canonicalUrl;

/** Crawlers that gather text to train AI models (Agreement section 11(f)). */
export const AI_TRAINING_CRAWLERS = [
  "GPTBot",
  "CCBot",
  "Google-Extended",
  "ClaudeBot",
  "anthropic-ai",
  "PerplexityBot",
  "Applebot-Extended",
  "Bytespider",
  "meta-externalagent",
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Text-and-data-mining reservation (Agreement section 11(f)): AI training crawlers
      // may not copy the site.
      {
        userAgent: [...AI_TRAINING_CRAWLERS],
        disallow: "/",
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/login",
          "/profile",
          "/api",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify-email",
          "/agreement/accept",
        ],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
