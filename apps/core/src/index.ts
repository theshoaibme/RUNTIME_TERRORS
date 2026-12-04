import { loadAppConfig } from './infrastructure/config/env';
import { createContainer } from './infrastructure/container';
import { createHttpApp } from './infrastructure/http/server';

const { env, sloConfig, platformConfig } = loadAppConfig();
const container = createContainer(env, sloConfig, platformConfig);
const app = createHttpApp(container);

console.log(
  `[cha-bagan/core] API instance ${env.instanceId} listening on http://0.0.0.0:${env.port}`
);

export default {
  port: env.port,
  fetch: app.fetch,
};
