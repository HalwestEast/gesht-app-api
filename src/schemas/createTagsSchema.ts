import { z } from "zod";

export const createTagsSchema = z.object({
  tags: z
    .union([z.string(), z.array(z.string())])
    .transform((value) => {
      const arr = typeof value === "string" ? value.split(",") : value;

      // Can be empty: that removes all tags
      return [
        ...new Set(
          arr.map((tag) => tag.trim()).filter((tag) => tag.length > 0),
        ),
      ];
    }),
});

export type CreateTagsInput = z.infer<typeof createTagsSchema>;
