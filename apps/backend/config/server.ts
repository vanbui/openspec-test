import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  // Behind a TLS proxy (the showcase and Demo edge), so Koa trusts X-Forwarded-Proto and
  // the admin refresh cookie is marked secure. Off by default.
  proxy: {
    koa: env.bool('IDAMBOX_TRUST_PROXY', false),
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});

export default config;
