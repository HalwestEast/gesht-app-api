export type DerivedTripStatus =
  | "planning"
  | "ongoing"
  | "completed"
  | "cancelled";

export const calculateTripStatus = (
  startDate: Date | null,
  endDate: Date | null,
  cancelledAt: Date | null,
): DerivedTripStatus => {
  const now = new Date();

  if (cancelledAt) return "cancelled";
  if (!startDate || !endDate) return "planning";

  const endOfDay = new Date(endDate);
  endOfDay.setHours(23, 59, 59, 999);

  if (endOfDay < now) return "completed";
  if (startDate <= now && endOfDay >= now) return "ongoing";
  if (startDate > now) return "planning";

  return "planning";
};
