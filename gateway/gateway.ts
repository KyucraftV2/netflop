import { createGateway } from "../lib/gateway";
import { logger } from "../lib/log";

/**
 * Point d'entrée de la passerelle (`node gateway.js`, même image que le hub).
 * Variables : NETFLOP_HUB_URL (défaut http://hub:3000), GATEWAY_PORT (défaut 3000).
 */

const log = logger("gateway");
const hubUrl = process.env.NETFLOP_HUB_URL ?? "http://hub:3000";
const port = Number(process.env.GATEWAY_PORT ?? 3000);

const server = createGateway({ hubUrl });
server.listen(port, "0.0.0.0", () => log.info("passerelle démarrée", { port, hub: hubUrl }));

function stop(signal: string) {
  log.info("arrêt de la passerelle", { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
  server.closeAllConnections();
}
process.on("SIGTERM", () => stop("SIGTERM"));
process.on("SIGINT", () => stop("SIGINT"));
