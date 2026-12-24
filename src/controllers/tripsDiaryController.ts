import { successResponse, errorResponse } from "../utils/responses.ts";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.ts";
import { db } from "../lib/index.ts";
import { calculateTripStatus } from "../utils/calculateTripStatus.ts";
import { tripsDiary } from "../db/schema/tripsDiary.ts";
import { removedTrips } from "../db/schema/removedTrips.ts";
import { eq, and } from "drizzle-orm";

/** GET /trips/diary */
export const getTripsDiary = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const userId = String(request.userId);

  try {
    const diaryEntries = await db.query.tripsDiary.findMany({
      where: (d, { eq }) => eq(d.userId, userId),
      orderBy: (d, { desc }) => desc(d.addedAt),
      with: {
        trip: {
          with: {
            // Only the first photo that was added: it's the trip's cover
            images: {
              columns: { url: true },
              orderBy: (img, { asc }) => [asc(img.createdAt)],
              limit: 1,
            },
          },
        },
      },
    });

    const result = diaryEntries.map((entry) => ({
      id: entry.id,
      tripId: entry.tripId,
      tripName: entry.trip.title,
      coverImage: entry.trip.images[0]?.url ?? null,
      tripDescription: entry.trip.description,
      destination: entry.trip.destination,
      startDate: entry.trip.startDate,
      endDate: entry.trip.endDate,
      diaryNotes: entry.notes,
      rating: entry.rating,
      diaryAddedAt: entry.addedAt,
      status: "completed",
    }));

    return successResponse(response, result);
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch diary");
  }
};

/** POST /trips/:id/diary */
export const addTripToDiary = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const userId = String(request.userId);
  const { notes, rating } = request.body;

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  // Validate rating if provided
  if (rating !== undefined && rating !== null) {
    if (typeof rating !== "number" || rating < 0 || rating > 5) {
      return errorResponse(response, 400, "Rating must be between 0 and 5");
    }
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: {
          columns: { userId: true },
        },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    const isCreator = trip.createdBy === userId;
    const isMember = trip.members.some((member) => member.userId === userId);

    if (!isCreator && !isMember) {
      return errorResponse(response, 403, "No access to this trip");
    }

    // Validate completed status
    const status = calculateTripStatus(
      trip.startDate ?? null,
      trip.endDate ?? null,
      trip.cancelledAt ?? null,
    );

    if (status !== "completed") {
      return errorResponse(
        response,
        400,
        "Only completed trips can be added to diary",
      );
    }

    // Check if already in diary
    const existing = await db.query.tripsDiary.findFirst({
      where: (d, { eq, and }) =>
        and(eq(d.userId, userId), eq(d.tripId, tripId)),
    });

    if (existing) {
      return errorResponse(response, 400, "Trip already exists in diary");
    }

    await db.transaction(async (tx) => {
      // Insert diary entry
      await tx.insert(tripsDiary).values({
        userId,
        tripId,
        notes: notes ?? null,
        rating: rating ?? null,
      });

      // Remove from removed_trips if it exists there
      await tx
        .delete(removedTrips)
        .where(
          and(eq(removedTrips.tripId, tripId), eq(removedTrips.userId, userId)),
        );
    });

    const inserted = await db.query.tripsDiary.findFirst({
      where: (d, { eq, and }) =>
        and(eq(d.userId, userId), eq(d.tripId, tripId)),
      with: {
        trip: true,
      },
    });

    return successResponse(response, {
      message: "Trip added to diary",
      diaryEntry: {
        id: inserted!.id,
        tripId: inserted!.tripId,
        notes: inserted!.notes,
        rating: inserted!.rating,
        addedAt: inserted!.addedAt,
      },
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to add trip to diary");
  }
};

/** PATCH /trips/diary/:diaryId */
export const updateDiaryEntry = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const diaryId = Number(request.params.diaryId);
  const userId = String(request.userId);
  const { notes, rating } = request.body;

  if (isNaN(diaryId)) {
    return errorResponse(response, 400, "Invalid diary entry ID");
  }

  // Validate that at least one field is provided
  if (notes === undefined && rating === undefined) {
    return errorResponse(
      response,
      400,
      "At least one of notes or rating must be provided",
    );
  }

  // Validate rating if provided
  if (rating !== undefined && rating !== null) {
    if (typeof rating !== "number" || rating < 0 || rating > 5) {
      return errorResponse(response, 400, "Rating must be between 0 and 5");
    }
  }

  try {
    const entry = await db.query.tripsDiary.findFirst({
      where: (d, { eq }) => eq(d.id, diaryId),
    });

    if (!entry) {
      return errorResponse(response, 404, "Diary entry not found");
    }

    if (entry.userId !== userId) {
      return errorResponse(
        response,
        403,
        "You don't have permission to update this entry",
      );
    }

    // Build update object dynamically
    const updateData: { notes?: string | null; rating?: number | null } = {};
    if (notes !== undefined) {
      updateData.notes = notes ?? null;
    }
    if (rating !== undefined) {
      updateData.rating = rating ?? null;
    }

    const [updated] = await db
      .update(tripsDiary)
      .set(updateData)
      .where(eq(tripsDiary.id, diaryId))
      .returning();

    if (!updated) {
      return errorResponse(response, 500, "Failed to update diary entry");
    }

    return successResponse(response, {
      message: "Diary entry updated successfully",
      diaryEntry: {
        id: updated.id,
        notes: updated.notes,
        rating: updated.rating,
      },
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to update diary entry");
  }
};

/** DELETE /trips/diary/:diaryId */
export const deleteDiaryEntry = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const diaryId = Number(request.params.diaryId);
  const userId = String(request.userId);

  if (isNaN(diaryId)) {
    return errorResponse(response, 400, "Invalid diary entry ID");
  }

  try {
    const entry = await db.query.tripsDiary.findFirst({
      where: (d, { eq }) => eq(d.id, diaryId),
    });

    if (!entry) {
      return errorResponse(response, 404, "Diary entry not found");
    }

    if (entry.userId !== userId) {
      return errorResponse(
        response,
        403,
        "You don't have permission to delete this entry",
      );
    }

    await db.transaction(async (tx) => {
      await tx.delete(tripsDiary).where(eq(tripsDiary.id, diaryId));

      await tx
        .insert(removedTrips)
        .values({ userId, tripId: entry.tripId })
        .onConflictDoNothing();
    });

    return successResponse(response, {
      message: "Diary entry deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to delete diary entry");
  }
};
