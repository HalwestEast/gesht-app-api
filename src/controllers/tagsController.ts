import { successResponse, errorResponse } from "../utils/responses.ts";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.ts";
import { db } from "../lib/index.ts";
import { tags, tripsToTags } from "../db/schema/tags.ts";
import { inArray, and, eq, isNull, desc } from "drizzle-orm";
import type { CreateTagsInput } from "../schemas/createTagsSchema.ts";
import { trips } from "../db/schema/trips.ts";

/** GET /trips/:tripId/tags */
export const getTripTags = async (req: AuthenticatedRequest, res: Response) => {
  const userId = String(req.userId);
  const tripId = Number(req.params.tripId);

  try {
    // Verify trip belongs to trip member
    const trip = await db.query.trips.findFirst({
      where: (trips, { eq, and }) => and(eq(trips.id, tripId)),
      with: {
        members: {
          where: (members, { eq }) => eq(members.userId, userId),
        },
      },
    });

    if (!trip || trip.members.length === 0) {
      throw new Error("Trip not found or user is not a member");
    }

    // Get tags for this specific trip
    const tripTags = await db
      .select({
        id: tags.id,
        name: tags.name,
        createdAt: tags.createdAt,
      })
      .from(tripsToTags)
      .innerJoin(tags, eq(tripsToTags.tagId, tags.id))
      .where(eq(tripsToTags.tripId, tripId));

    return successResponse(res, tripTags);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch trip tags");
  }
};

/** PUT /trips/:tripId/tags */
export const updateTripTags = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);
  const tripId = Number(req.params.tripId);
  const { tags: tagsFromRequest } = req.body as { tags: string[] };

  if (!Array.isArray(tagsFromRequest)) {
    return errorResponse(res, 400, "Tags must be an array");
  }

  const normalizedTags = Array.from(
    new Set(tagsFromRequest.map((t) => t.trim().toLowerCase()).filter(Boolean)),
  );

  try {
    const trip = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.createdBy, userId)))
      .limit(1);

    if (!trip.length) {
      return errorResponse(res, 404, "Trip not found");
    }

    const result = await db.transaction(async (tx) => {
      const existingTags = await tx
        .select()
        .from(tags)
        .where(
          and(eq(tags.userId, userId), inArray(tags.name, normalizedTags)),
        );

      const existingNames = new Set(existingTags.map((t) => t.name));

      const newTagNames = normalizedTags.filter(
        (name) => !existingNames.has(name),
      );

      let allTags = [...existingTags];

      if (newTagNames.length > 0) {
        const insertedTags = await tx
          .insert(tags)
          .values(
            newTagNames.map((name) => ({
              name,
              userId,
            })),
          )
          .onConflictDoNothing()
          .returning();

        allTags = [...allTags, ...insertedTags];
      }

      await tx.delete(tripsToTags).where(eq(tripsToTags.tripId, tripId));

      if (allTags.length > 0) {
        await tx.insert(tripsToTags).values(
          allTags.map((tag) => ({
            tripId,
            tagId: tag.id,
          })),
        );
      }

      return allTags;
    });

    return successResponse(res, { tags: result });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to update trip tags");
  }
};
