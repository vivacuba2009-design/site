/* synaps-rop — воркер демо «ИИ-отдел продаж» на rop.synaps.bond.
   Только статика: файлы лежат в ./rop (assets binding ASSETS).
   Маршрут /sales на основном synaps.bond отдаёт 301 сюда из src/index.js. */

export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  }
};
