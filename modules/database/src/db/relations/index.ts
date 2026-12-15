import { sessionsRelations } from "./sessions.ts";
import { tasksRelations } from "./tasks.ts";
import { usersRelations } from "./users.ts";

export const relations = {
  ...usersRelations,
  ...tasksRelations,
  ...sessionsRelations,
};
