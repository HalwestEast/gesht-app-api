import { z } from "zod";

export const createTagsSchema = z.object({
  tags: z
    .union([z.string(), z.array(z.string())])
    .transform((value) => {
      const arr = typeof value === "string" ? value.split(",") : value;

      return [
        ...new Set(
          arr.map((tag) => tag.trim()).filter((tag) => tag.length > 0),
        ),
      ];
    })
    .refine((arr) => arr.length > 0, {
      message: "At least one tag is required",
    }),
});

export type CreateTagsInput = z.infer<typeof createTagsSchema>;
