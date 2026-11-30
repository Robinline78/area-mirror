// Environnement Jest de la PoC : celui de jest-expo, plus le vrai fetch de Node.
// Les presets React Native / Expo remplacent fetch par un bouchon qui ne fait aucune requête.
// On garde ici l'implémentation de Node pour que les tests parlent au vrai faux-serveur HTTP.
const Base = require('jest-expo/src/preset/nativeEnvironment.js');

module.exports = class PocEnvironment extends (Base.default ?? Base) {
  constructor(config, context) {
    super(config, context);
    this.global.__node = { fetch, AbortController, Headers, Request, Response };
  }
};
