// Einstieg bei Cloudflare. Mehr als die Übergabe geschieht hier nicht.

import { answer, runSchedule } from "./app.js";
import { cloudflareEnvironment, connectionOf } from "./plattform/cloudflare.js";
import { useEnvironment } from "./plattform/index.js";

export default {
  async fetch(request, env, context) {
    useEnvironment(cloudflareEnvironment(env));
    return answer(request, { address: connectionOf(request), later: (promise) => context.waitUntil(promise) });
  },
  async scheduled(event, env) {
    useEnvironment(cloudflareEnvironment(env));
    await runSchedule(event.cron);
  },
};
