import { z } from "zod";

const tripStatusValues = [
  "planning",
  "confirmed",
  "ongoing",
  "completed",
  "cancelled",
] as const;

export const TripSchema = z.object({
  title: z.string().min(1, "Title is required"),
  destination: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(tripStatusValues).default("planning"),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type Trip = z.infer<typeof TripSchema>;

export const TripMemberSchema = z.object({
  tripId: z.number(),
  userId: z.number(),
  role: z.enum(["admin", "member"]).default("member"),
});
export type TripMember = z.infer<typeof TripMemberSchema>;
