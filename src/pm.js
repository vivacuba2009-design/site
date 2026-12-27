/* synaps-pm — воркер демо «Проектный контур» на pm.synaps.bond.
   Только статика: файлы лежат в ./pm (assets binding ASSETS). */

export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  }
};
