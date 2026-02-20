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

  if (cancelledAt) {
    return "cancelled";
  }

  if (!startDate || !endDate) {
    return "planning";
  }

  if (endDate < now) {
    return "completed";
  }

  if (startDate <= now && endDate >= now) {
    return "ongoing";
  }

  if (startDate > now) {
    return "planning";
  }

  return "planning";
};
