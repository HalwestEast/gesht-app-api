import { z } from "zod";

const tripStatusValues = [
  "planning",
  "confirmed",
  "ongoing",
  "completed",
  "cancelled",
] as const;

/** The trip's map pin, in degrees. `null` for both means "no pin". */
const pinFields = {
  destinationLat: z.number().min(-90).max(90).nullish(),
  destinationLng: z.number().min(-180).max(180).nullish(),
};

/**
 * Half a pin can't be shown on a map, so the two fields must be the same kind:
 * two numbers, two nulls, or both left out.
 */
const isWholePin = (pin: {
  destinationLat?: number | null | undefined;
  destinationLng?: number | null | undefined;
}) => typeof pin.destinationLat === typeof pin.destinationLng;

const WHOLE_PIN_ERROR = {
  message: "destinationLat and destinationLng must be sent together",
  path: ["destinationLat"],
};

export const TripSchema = z
  .object({
    title: z.string().min(1, "Title is required"),
    destination: z.string().optional(),
    ...pinFields,
    description: z.string().optional(),
    status: z.enum(tripStatusValues).default("planning"),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  })
  .refine(isWholePin, WHOLE_PIN_ERROR);

export type Trip = z.infer<typeof TripSchema>;

/** Checks only the pin in a trip update. Other fields pass through as they are. */
export const TripPinSchema = z
  .object(pinFields)
  .refine(isWholePin, WHOLE_PIN_ERROR);

export const TripMemberSchema = z.object({
  tripId: z.number(),
  userId: z.number(),
  role: z.enum(["admin", "member"]).default("member"),
});
export type TripMember = z.infer<typeof TripMemberSchema>;
