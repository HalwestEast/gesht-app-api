import { z } from "zod";

export const SignInSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export type SignIn = z.infer<typeof SignInSchema>;

export const SignUpSchema = z.object({
  name: z.string().min(1),
  email: z.email(),
  password: z.string().min(6),
});
export type SignUp = z.infer<typeof SignUpSchema>;
