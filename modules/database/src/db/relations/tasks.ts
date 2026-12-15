import { defineRelationsPart } from "drizzle-orm";

import { tasks, users } from "../schema/index.ts";

export const tasksRelations = defineRelationsPart({ tasks, users }, (r) => ({
  tasks: {
    user: r.one.users({
      from: r.tasks.userId,
      to: r.users.id,
      optional: false,
    }),
  },
}));
