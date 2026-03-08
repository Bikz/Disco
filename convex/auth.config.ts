import type { AuthConfig } from 'convex/server';

const domain = process.env.CONVEX_OIDC_DOMAIN;
const applicationID = process.env.CONVEX_OIDC_APPLICATION_ID;

export default {
  providers:
    domain && applicationID
      ? [
          {
            domain,
            applicationID,
          },
        ]
      : [],
} satisfies AuthConfig;
