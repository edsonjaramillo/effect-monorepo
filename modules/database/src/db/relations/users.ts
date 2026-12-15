import { defineRelationsPart } from "drizzle-orm";

import { sessions, tasks, users } from "../schema/index.ts";

export const usersRelations = defineRelationsPart({ users, tasks, sessions }, (r) => ({
  users: {
    tasks: r.many.tasks({ from: r.users.id, to: r.tasks.userId }),
    sessions: r.many.sessions({ from: r.users.id, to: r.sessions.userId }),
  },
}));
