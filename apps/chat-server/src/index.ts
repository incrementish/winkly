import http from "http";

import { createApp } from "./app.js";
import { env } from "./env.js";
import { log } from "./log.js";
import { pubClient, redis, subClient } from "./redis.js";
import { createShutdown } from "./shutdown.js";
import {
  createSocketServer,
  enforceBans,
  enforceMembers,
  enforceModerators,
  liveGuestProfile,
  removeAccountConnections,
  removeSessionConnections,
  roomOccupancy,
} from "./socket.js";
import { startPublicRoomsSync } from "./rooms.js";
import { startBansSync } from "./bans.js";
import { startLegalSync } from "./legal.js";
import { startMemberNamesSync } from "./members.js";
import { startModeratorsSync } from "./names.js";
import { startReportsPrune } from "./reports.js";
import { startMemberFeaturesPrune } from "./memberFeatures.js";
import { ensureRetentionCutoff } from "./guestContacts.js";

await ensureRetentionCutoff();

const httpServer = http.createServer(
  createApp({
    occupancy: () => roomOccupancy(io),
    onAccountRemoved: (userId) => removeAccountConnections(io, userId),
    onSessionRevoked: (sessionId) => removeSessionConnections(io, sessionId),
    guests: (guestId) => liveGuestProfile(io, guestId),
  }),
);
const io = createSocketServer(httpServer);

const timers = [
  startPublicRoomsSync(() => {
    io.of("/lobby").emit("rooms:changed", { kind: "metadata" });
  }),
  startModeratorsSync((ids) => enforceModerators(io, ids)),
  startBansSync((hashes) => enforceBans(io, hashes)),
  startReportsPrune(),
  startMemberFeaturesPrune(),
  startLegalSync(),
  startMemberNamesSync((ids) => enforceMembers(io, ids)),
];

const shutdown = createShutdown({
  io,
  timers,
  redisClients: [redis, pubClient, subClient],
  exit: (code) => process.exit(code),
});

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));

httpServer.listen(env.PORT, () => {
  log.info("chat-server listening", { port: env.PORT });
});
