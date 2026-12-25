import { and, eq } from "drizzle-orm";
import {
  tripMemberResponsibilities,
  trips,
  tripMembers,
} from "../db/schema/index.js";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";

/** A note without spaces around it, or null when there's nothing in it */
const cleanNotes = (notes: string | null | undefined) => notes?.trim() || null;

/** GET /trips/:id/responsibilities */
export const getTripResponsibilities = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const userId = String(request.userId);

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: { columns: { userId: true } },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    const isCreator = trip.createdBy === userId;
    const isMember = trip.members.some((m) => m.userId === userId);

    if (!isCreator && !isMember) {
      return errorResponse(response, 403, "You don't have access to this trip");
    }

    const responsibilities = await db.query.tripMemberResponsibilities.findMany(
      {
        where: (r, { eq }) => eq(r.tripId, tripId),
        with: {
          user: {
            columns: { id: true, name: true, email: true, image: true },
          },
        },
        // Without this, a role moves to the end when its note changes
        orderBy: (r, { asc }) => [asc(r.createdAt), asc(r.id)],
      },
    );

    return successResponse(response, responsibilities);
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch responsibilities");
  }
};

/** POST /trips/:id/responsibilities */
export const assignResponsibility = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const userId = String(request.userId);
  const { memberId, responsibility, notes } = request.body;

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: { columns: { userId: true, role: true } },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    // Only creator or admin can assign responsibilities
    const isCreator = trip.createdBy === userId;
    const memberRole = trip.members.find((m) => m.userId === userId)?.role;
    const isAdmin = memberRole === "admin";

    if (!isCreator && !isAdmin) {
      return errorResponse(
        response,
        403,
        "You don't have permission to assign responsibilities",
      );
    }

    // Ensure the target member is actually in the trip
    const targetIsMember = trip.members.some((m) => m.userId === memberId);
    const targetIsCreator = trip.createdBy === memberId;

    if (!targetIsMember && !targetIsCreator) {
      return errorResponse(response, 404, "User is not a member of this trip");
    }

    // Check for duplicate — same member, same responsibility
    const existing = await db.query.tripMemberResponsibilities.findFirst({
      where: (r, { and, eq }) =>
        and(
          eq(r.tripId, tripId),
          eq(r.userId, memberId),
          eq(r.responsibility, responsibility),
        ),
    });

    if (existing) {
      return errorResponse(
        response,
        409,
        "This member already has this responsibility",
      );
    }

    const [inserted] = await db
      .insert(tripMemberResponsibilities)
      .values({
        tripId,
        userId: memberId,
        responsibility,
        notes: cleanNotes(notes),
      })
      .returning();

    return successResponse(response, { data: inserted });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to assign responsibility");
  }
};

/** DELETE /trips/:id/responsibilities/:responsibilityId */
export const removeResponsibility = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const responsibilityId = Number(request.params.responsibilityId);
  const userId = String(request.userId);

  if (isNaN(tripId) || isNaN(responsibilityId)) {
    return errorResponse(response, 400, "Invalid trip ID or responsibility ID");
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: { columns: { userId: true, role: true } },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    // Only creator or admin can remove responsibilities
    const isCreator = trip.createdBy === userId;
    const memberRole = trip.members.find((m) => m.userId === userId)?.role;
    const isAdmin = memberRole === "admin";

    if (!isCreator && !isAdmin) {
      return errorResponse(
        response,
        403,
        "You don't have permission to remove responsibilities",
      );
    }

    const existing = await db.query.tripMemberResponsibilities.findFirst({
      where: (r, { and, eq }) =>
        and(eq(r.id, responsibilityId), eq(r.tripId, tripId)),
    });

    if (!existing) {
      return errorResponse(response, 404, "Responsibility not found");
    }

    await db
      .delete(tripMemberResponsibilities)
      .where(
        and(
          eq(tripMemberResponsibilities.id, responsibilityId),
          eq(tripMemberResponsibilities.tripId, tripId),
        ),
      );

    return successResponse(response, {
      message: "Responsibility removed successfully",
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to remove responsibility");
  }
};

/** PATCH /trips/:id/responsibilities/:responsibilityId */
export const updateResponsibility = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const responsibilityId = Number(request.params.responsibilityId);
  const userId = String(request.userId);
  const { notes } = request.body;

  if (isNaN(tripId) || isNaN(responsibilityId)) {
    return errorResponse(response, 400, "Invalid trip ID or responsibility ID");
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: { columns: { userId: true, role: true } },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    const isCreator = trip.createdBy === userId;
    const membership = trip.members.find((m) => m.userId === userId);

    if (!isCreator && !membership) {
      return errorResponse(response, 403, "You don't have access to this trip");
    }

    const existing = await db.query.tripMemberResponsibilities.findFirst({
      where: (r, { and, eq }) =>
        and(eq(r.id, responsibilityId), eq(r.tripId, tripId)),
    });

    if (!existing) {
      return errorResponse(response, 404, "Responsibility not found");
    }

    // The creator and admins, and also whoever has this role: it's their note
    const isAdmin = membership?.role === "admin";
    const isTheirs = existing.userId === userId;

    if (!isCreator && !isAdmin && !isTheirs) {
      return errorResponse(
        response,
        403,
        "You don't have permission to update responsibilities",
      );
    }

    const [updated] = await db
      .update(tripMemberResponsibilities)
      .set({ notes: cleanNotes(notes) })
      .where(
        and(
          eq(tripMemberResponsibilities.id, responsibilityId),
          eq(tripMemberResponsibilities.tripId, tripId),
        ),
      )
      .returning();

    return successResponse(response, { data: updated });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to update responsibility");
  }
};
