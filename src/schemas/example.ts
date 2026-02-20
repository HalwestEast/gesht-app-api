import { z } from "zod";

export const ExampleSchema = z.object({
  name: z.string().min(1),
  age: z.number().min(0),
});

export type Example = z.infer<typeof ExampleSchema>;
