import { defineRelationsPart } from "drizzle-orm";

import { sessions, users } from "../schema/index.ts";

export const sessionsRelations = defineRelationsPart({ sessions, users }, (r) => ({
  sessions: {
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
      optional: false,
    }),
  },
}));
