import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { tripImages, tripMembers } from "../db/schema/index.ts";
import { eq, and } from "drizzle-orm";
import { successResponse, errorResponse } from "../utils/responses.js";

/** GET /trips/:tripId/images */
export const getTripImages = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.tripId);
  const userId = String(request.userId);

  try {
    const isMember = await db.query.tripMembers.findFirst({
      where: (m, { and, eq }) =>
        and(eq(m.tripId, tripId), eq(m.userId, userId)),
    });

    if (!isMember)
      return errorResponse(response, 403, "Not a member of this trip");

    const images = await db.query.tripImages.findMany({
      where: (img, { eq }) => eq(img.tripId, tripId),
      with: {
        uploader: { columns: { id: true, name: true, image: true } },
      },
      orderBy: (img, { desc }) => [desc(img.createdAt)],
    });

    return successResponse(response, { data: images });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch images");
  }
};

/** POST /trips/:tripId/images */
export const addTripImage = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.tripId);
  const userId = String(request.userId);
  const { url } = request.body;

  if (!url) return errorResponse(response, 400, "Image URL is required");

  try {
    const isMember = await db.query.tripMembers.findFirst({
      where: (m, { and, eq }) =>
        and(eq(m.tripId, tripId), eq(m.userId, userId)),
    });

    if (!isMember)
      return errorResponse(response, 403, "Not a member of this trip");

    const [newImage] = await db
      .insert(tripImages)
      .values({ tripId, uploadedBy: userId, url })
      .returning();

    if (!newImage)
      return errorResponse(response, 500, "Failed to create image");

    const imageWithUploader = await db.query.tripImages.findFirst({
      where: (img, { eq }) => eq(img.id, newImage.id),
      with: {
        uploader: { columns: { id: true, name: true, image: true } },
      },
    });

    return successResponse(response, { data: imageWithUploader });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to add image");
  }
};

/** DELETE /trips/:tripId/images/:imageId */
export const deleteTripImage = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.tripId);
  const imageId = Number(request.params.imageId);
  const userId = String(request.userId);

  try {
    const image = await db.query.tripImages.findFirst({
      where: (img, { eq }) => eq(img.id, imageId),
    });

    if (!image) return errorResponse(response, 404, "Image not found");
    if (image.tripId !== tripId)
      return errorResponse(response, 400, "Image does not belong to this trip");

    // Check if user is trip creator
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      columns: { createdBy: true },
    });

    const isTripCreator = trip?.createdBy === userId;
    const isUploader = image.uploadedBy === userId;

    if (!isTripCreator && !isUploader)
      return errorResponse(response, 403, "Not allowed to delete this image");

    await db.delete(tripImages).where(eq(tripImages.id, imageId));

    return successResponse(response, { message: "Image deleted" });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to delete image");
  }
};
