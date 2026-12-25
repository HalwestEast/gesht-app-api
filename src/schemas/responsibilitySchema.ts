import { z } from "zod";
import { responsibilityTypeEnum } from "../db/schema/index.js";

/** The longest note a role can have. The client's note box has the same limit. */
export const MAX_NOTE_LENGTH = 500;

const notes = z
  .string()
  .max(MAX_NOTE_LENGTH, `Notes can be up to ${MAX_NOTE_LENGTH} characters`)
  .nullish();

/** POST /trips/:id/responsibilities */
export const AssignResponsibilitySchema = z.object({
  memberId: z.string().min(1, "memberId is required"),
  responsibility: z.enum(
    responsibilityTypeEnum.enumValues,
    "Unknown responsibility",
  ),
  notes,
});

/** PATCH /trips/:id/responsibilities/:responsibilityId */
export const UpdateResponsibilitySchema = z.object({ notes });
