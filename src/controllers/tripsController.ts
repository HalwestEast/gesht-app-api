import { eq, and, ne, or, inArray } from "drizzle-orm";
import {
  trips,
  tripMembers,
  tripMemberResponsibilities,
  tripInvitations,
  notifications,
  removedTrips,
  tripsDiary,
} from "../db/schema/index.js";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { calculateTripStatus } from "../utils/calculateTripStatus.ts";
import { publishNotifications } from "../realtime/liveNotifications.ts";

/** The `tx` that db.transaction() passes to its callback */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Deletes the roles (Driver, Cooking…) `userId` has in `tripId`. Used when
 * someone stops being part of a trip: those rows belong to the person and the
 * trip, not to the membership, so they would stay behind.
 */
async function deleteTripRolesFor(
  tx: Transaction,
  userId: string,
  tripId: number,
) {
  await tx
    .delete(tripMemberResponsibilities)
    .where(
      and(
        eq(tripMemberResponsibilities.tripId, tripId),
        eq(tripMemberResponsibilities.userId, userId),
      ),
    );
}

/**
 * Deletes the notifications `userId` has about `tripId`: the ones about the
 * trip itself (someone joined, left…) and the one about their invitation to
 * it. Used when someone stops being part of a trip, so their activity feed
 * doesn't keep pointing at a trip they can no longer open.
 *
 * It finds the invitation notifications through their invitation, so call it
 * before deleting that invitation.
 */
async function deleteTripNotificationsFor(
  tx: Transaction,
  userId: string,
  tripId: number,
) {
  const invitations = await tx
    .select({ id: tripInvitations.id })
    .from(tripInvitations)
    .where(
      and(
        eq(tripInvitations.tripId, tripId),
        eq(tripInvitations.invitedUserId, userId),
      ),
    );

  const aboutTheTrip = and(
    eq(notifications.entityType, "trip"),
    eq(notifications.entityId, String(tripId)),
  );
  const aboutTheirInvitation =
    invitations.length > 0
      ? and(
          eq(notifications.entityType, "trip_invitation"),
          inArray(
            notifications.entityId,
            invitations.map((invitation) => String(invitation.id)),
          ),
        )
      : undefined;

  await tx
    .delete(notifications)
    .where(
      and(
        eq(notifications.recipientId, userId),
        or(aboutTheTrip, aboutTheirInvitation),
      ),
    );
}

/** GET /trips */
export const getTrips = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const userId = String(request.userId);

  try {
    const userTrips = await db.query.trips.findMany({
      where: (t, { eq, ne, or, and, exists, notExists, isNull }) =>
        and(
          or(
            eq(t.createdBy, userId),
            exists(
              db
                .select()
                .from(tripMembers)
                .where(
                  and(
                    eq(tripMembers.tripId, t.id),
                    eq(tripMembers.userId, userId),
                  ),
                ),
            ),
          ),
          isNull(t.deletedAt),
          notExists(
            db
              .select()
              .from(removedTrips)
              .where(
                and(
                  eq(removedTrips.tripId, t.id),
                  eq(removedTrips.userId, userId),
                ),
              ),
          ),
          notExists(
            db
              .select()
              .from(tripsDiary)
              .where(
                and(eq(tripsDiary.tripId, t.id), eq(tripsDiary.userId, userId)),
              ),
          ),
        ),

      with: {
        members: {
          with: {
            user: {
              columns: {
                id: true,
                name: true,
                email: true,
                createdAt: true,
                image: true,
              },
            },
          },
          columns: { id: true, role: true },
        },
        // Only the first photo that was added: it's the trip's cover
        images: {
          columns: { url: true },
          orderBy: (img, { asc }) => [asc(img.createdAt)],
          limit: 1,
        },
      },
    });

    const tripsWithStatus = userTrips.map(({ images, ...trip }) => ({
      ...trip,
      coverImage: images[0]?.url ?? null,
      status: calculateTripStatus(
        trip.startDate ?? null,
        trip.endDate ?? null,
        trip.cancelledAt ?? null,
      ),
    }));

    return successResponse(response, tripsWithStatus);
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch trips");
  }
};

/** GET /trips/:id/invite-users - Get list of users that can be invited */
export const getInviteUsers = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const tripId = Number(req.params.id);
  const userId = String(req.userId);

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: {
          columns: { userId: true, role: true },
        },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    const isCreator = trip.createdBy === userId;
    const memberRole = trip.members.find((m) => m.userId === userId)?.role;
    const isAdmin = memberRole === "admin";

    if (!isCreator && !isAdmin) {
      return errorResponse(
        response,
        403,
        "You don't have permission to invite users to this trip",
      );
    }

    // Get all users that the current user follows
    const followedUsers = await db.query.follows.findMany({
      where: (f, { eq }) => eq(f.followerId, userId),
      with: {
        followingUser: {
          columns: { id: true, name: true, email: true },
        },
      },
    });

    const followedUserIds = followedUsers.map((f) => f.followingId);

    // Get existing trip members
    const existingMembers = await db.query.tripMembers.findMany({
      where: (tm, { eq }) => eq(tm.tripId, tripId),
      columns: { userId: true },
    });

    const existingMemberIds = existingMembers.map((m) => m.userId);

    // Get pending invitations
    const pendingInvites = await db.query.tripInvitations.findMany({
      where: (ti, { and, eq }) =>
        and(eq(ti.tripId, tripId), eq(ti.status, "pending")),
      columns: { invitedUserId: true },
    });

    const pendingInviteUserIds = pendingInvites.map((i) => i.invitedUserId);

    // Filter out users who are already members or have pending invites
    const excludedUserIds = [...existingMemberIds, ...pendingInviteUserIds];

    const invitableUsers = followedUsers
      .filter((f) => !excludedUserIds.includes(f.followingId))
      .map((f) => f.followingUser);

    return successResponse(response, invitableUsers);
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch invitable users");
  }
};

/** GET /trips/:id */
export const getTripById = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const tripId = Number(req.params.id);
  const userId = String(req.userId);

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    const result = await db.query.trips.findFirst({
      with: {
        members: {
          with: {
            user: {
              columns: {
                id: true,
                name: true,
                email: true,
                createdAt: true,
                image: true,
              },
            },
          },
          columns: { id: true, role: true },
        },
        images: {
          with: {
            uploader: { columns: { id: true, name: true, image: true } },
          },
          orderBy: (img, { desc }) => [desc(img.createdAt)],
        },
      },
      where: (trips, { eq }) => eq(trips.id, tripId),
    });

    if (!result) {
      return errorResponse(response, 404, "Trip not found");
    }

    // Check if user has access (creator or member)
    const isCreator = result.createdBy === userId;
    const isMember = result.members.some((member) => member.user.id === userId);

    if (!isCreator && !isMember) {
      return errorResponse(response, 403, "You don't have access to this trip");
    }

    // Get all diary entries for this trip
    const allDiaryEntries = await db.query.tripsDiary.findMany({
      where: (d, { eq }) => eq(d.tripId, tripId),
    });

    // Create a map of userId to diary entry
    const diaryMap = new Map(
      allDiaryEntries.map((entry) => [entry.userId, entry]),
    );

    // Check if current user has this trip in their diary
    const userDiaryEntry = diaryMap.get(userId);

    // Only check removed trips if user hasn't added to diary
    if (!userDiaryEntry) {
      const isRemoved = await db.query.removedTrips.findFirst({
        where: (rt, { and, eq }) =>
          and(eq(rt.tripId, tripId), eq(rt.userId, userId)),
      });

      if (isRemoved) {
        return errorResponse(response, 404, "Trip not found");
      }
    }

    // Merge members with their ratings and notes
    const membersWithRatings = result.members.map((member) => {
      const diaryEntry = diaryMap.get(member.user.id);
      return {
        id: member.id,
        role: member.role,
        user: member.user,
        rating: diaryEntry?.rating ?? null,
        notes: diaryEntry?.notes ?? null,
      };
    });

    const tripWithStatus = {
      ...result,
      // The same photo as in getTrips: images are newest first here, so the
      // first one that was added is at the end
      coverImage: result.images.at(-1)?.url ?? null,
      members: membersWithRatings,
      status: calculateTripStatus(
        result.startDate ?? null,
        result.endDate ?? null,
        result.cancelledAt ?? null,
      ),
      isInDiary: !!userDiaryEntry,
      diaryId: userDiaryEntry?.id ?? null,
    };

    return successResponse(response, tripWithStatus);
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch trip");
  }
};

/** POST /trips */
export const createTrip = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;

  try {
    const {
      title,
      destination,
      destinationLat,
      destinationLng,
      description,
      startDate,
      endDate,
      invitedMembers = [],
    } = req.body;
    const creatorId = String(req.userId);
    const parsedStartDate = startDate ? new Date(startDate) : undefined;
    const parsedEndDate = endDate ? new Date(endDate) : undefined;

    if (parsedStartDate && parsedEndDate && parsedEndDate < parsedStartDate) {
      return errorResponse(
        response,
        400,
        "End date cannot be before start date",
      );
    }

    let inviteNotifications: { id: number }[] = [];

    const newTrip = await db.transaction(async (tx) => {
      const [insertedTrip] = await tx
        .insert(trips)
        .values({
          title,
          description,
          destination,
          destinationLat,
          destinationLng,
          startDate: parsedStartDate,
          endDate: parsedEndDate,
          createdBy: creatorId,
        })
        .returning();

      if (!insertedTrip) throw new Error("Failed to create trip");

      // Add the creator as admin
      await tx.insert(tripMembers).values({
        tripId: insertedTrip.id,
        userId: creatorId,
        role: "admin",
      });

      // Handle invited members
      if (invitedMembers.length > 0) {
        const validUsers = await tx.query.follows.findMany({
          where: (f, { and, eq, inArray }) =>
            and(
              eq(f.followerId, creatorId),
              inArray(f.followingId, invitedMembers),
            ),
        });

        const validUserIds = validUsers.map((f) => f.followingId);

        if (validUserIds.length > 0) {
          const insertedInvites = await tx
            .insert(tripInvitations)
            .values(
              validUserIds.map(
                (userId): typeof tripInvitations.$inferInsert => ({
                  tripId: insertedTrip.id,
                  invitedBy: creatorId,
                  invitedUserId: userId,
                  status: "pending",
                }),
              ),
            )
            .returning({
              id: tripInvitations.id,
              invitedUserId: tripInvitations.invitedUserId,
            });

          // Create notifications for invited users
          inviteNotifications = await tx
            .insert(notifications)
            .values(
              insertedInvites.map((invite) => ({
                recipientId: invite.invitedUserId,
                actorId: creatorId,
                type: "trip_invite",
                entityType: "trip_invitation",
                entityId: String(invite.id),
                isRead: false,
              })),
            )
            .returning({ id: notifications.id });
        }
      }

      return insertedTrip;
    });

    await publishNotifications(inviteNotifications);

    return successResponse(response, { data: newTrip });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to create trip");
  }
};

/** PATCH /trips/:id */
export const updateTripById = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const userId = String(request.userId);

  const {
    title,
    destination,
    destinationLat,
    destinationLng,
    description,
    startDate,
    endDate,
    cancel,
  } = request.body;

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    const existingTrip = await db.query.trips.findFirst({
      with: {
        members: {
          columns: { userId: true, role: true },
        },
      },
      where: (trips, { eq }) => eq(trips.id, tripId),
    });

    if (!existingTrip) {
      return errorResponse(response, 404, "Trip not found");
    }

    const isCreator = existingTrip.createdBy === userId;
    const memberRole = existingTrip.members.find(
      (m) => m.userId === userId,
    )?.role;

    if (!isCreator && memberRole !== "admin") {
      return errorResponse(
        response,
        403,
        "You don't have permission to update this trip",
      );
    }

    const updateData: any = {};

    if (title !== undefined) updateData.title = title;
    if (destination !== undefined) updateData.destination = destination;
    // TripPinSchema makes sure these two are sent together. null removes the pin.
    if (destinationLat !== undefined)
      updateData.destinationLat = destinationLat;
    if (destinationLng !== undefined)
      updateData.destinationLng = destinationLng;
    if (description !== undefined) updateData.description = description;

    // An empty date (the form sends "") clears it
    if (startDate !== undefined) {
      const parsed = startDate ? new Date(startDate) : null;
      if (parsed && isNaN(parsed.getTime())) {
        return errorResponse(response, 400, "Invalid start date format");
      }
      updateData.startDate = parsed;
    }

    if (endDate !== undefined) {
      const parsed = endDate ? new Date(endDate) : null;
      if (parsed && isNaN(parsed.getTime())) {
        return errorResponse(response, 400, "Invalid end date format");
      }
      updateData.endDate = parsed;
    }

    // Validate final date logic. `null` is a cleared date, so it must not
    // fall back to the saved one.
    const finalStartDate: Date | null =
      updateData.startDate !== undefined
        ? updateData.startDate
        : existingTrip.startDate;

    const finalEndDate: Date | null =
      updateData.endDate !== undefined
        ? updateData.endDate
        : existingTrip.endDate;

    if (finalStartDate && finalEndDate && finalEndDate < finalStartDate) {
      return errorResponse(
        response,
        400,
        "End date cannot be before start date",
      );
    }

    if (cancel === true) {
      updateData.cancelledAt = new Date();
    }

    const [updatedTrip] = await db
      .update(trips)
      .set(updateData)
      .where(eq(trips.id, tripId))
      .returning();

    return successResponse(response, { data: updatedTrip });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to update trip");
  }
};

/** DELETE /trips/:id */
export const deleteTrip = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const tripId = Number(request.params.id);
  const userId = String(req.userId);

  try {
    const tripRows = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.createdBy, userId)));

    const trip = tripRows[0];

    if (!trip) {
      return errorResponse(
        response,
        404,
        "Trip not found or you do not have permission",
      );
    }

    // Check if trip is completed
    const status = calculateTripStatus(
      trip.startDate ?? null,
      trip.endDate ?? null,
      trip.cancelledAt ?? null,
    );

    if (status === "completed") {
      return errorResponse(response, 400, "Cannot delete completed trips");
    }

    // Check if already soft deleted
    if (trip.deletedAt) {
      return errorResponse(response, 400, "Trip already deleted");
    }

    await db.transaction(async (tx) => {
      // Get all invitation IDs for this trip
      const invitations = await tx
        .select({ id: tripInvitations.id })
        .from(tripInvitations)
        .where(eq(tripInvitations.tripId, tripId));

      const invitationIds = invitations.map((inv) => String(inv.id));

      // Delete notifications for the trip itself
      await tx
        .delete(notifications)
        .where(
          and(
            eq(notifications.entityType, "trip"),
            eq(notifications.entityId, String(tripId)),
          ),
        );

      // Delete notifications for trip invitations
      if (invitationIds.length > 0) {
        for (const invitationId of invitationIds) {
          await tx
            .delete(notifications)
            .where(
              and(
                eq(notifications.entityType, "trip_invitation"),
                eq(notifications.entityId, invitationId),
              ),
            );
        }
      }

      // Delete trip invitations
      await tx
        .delete(tripInvitations)
        .where(eq(tripInvitations.tripId, tripId));

      // Delete trip members
      await tx.delete(tripMembers).where(eq(tripMembers.tripId, tripId));

      // Soft delete the trip
      await tx
        .update(trips)
        .set({ deletedAt: new Date() })
        .where(eq(trips.id, tripId));
    });

    return successResponse(response, { message: "Trip deleted successfully" });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to delete trip");
  }
};

/** DELETE /trips/:tripId/members/:memberId - Remove a member from a trip */
export const removeTripMember = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const tripId = Number(req.params.tripId);
  const memberIdToRemove = String(req.params.memberId);
  const userId = String(req.userId);

  try {
    // Get trip details with members
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: {
          columns: { id: true, userId: true, role: true },
        },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    // Check if the requesting user is the creator or an admin
    const isCreator = trip.createdBy === userId;
    const requestingUserMember = trip.members.find((m) => m.userId === userId);
    const isAdmin = requestingUserMember?.role === "admin";

    if (!isCreator && !isAdmin) {
      return errorResponse(
        response,
        403,
        "You don't have permission to remove members",
      );
    }

    // Find the member to remove
    const memberToRemove = trip.members.find(
      (m) => m.userId === memberIdToRemove,
    );

    if (!memberToRemove) {
      return errorResponse(response, 404, "Member not found in this trip");
    }

    // Prevent removing the creator
    if (memberIdToRemove === trip.createdBy) {
      return errorResponse(response, 400, "Cannot remove the trip creator");
    }

    const created = await db.transaction(async (tx) => {
      await tx
        .delete(tripMembers)
        .where(
          and(
            eq(tripMembers.tripId, tripId),
            eq(tripMembers.userId, memberIdToRemove),
          ),
        );

      await deleteTripRolesFor(tx, memberIdToRemove, tripId);

      // Their notifications about this trip would only lead to a trip they
      // can no longer open
      await deleteTripNotificationsFor(tx, memberIdToRemove, tripId);

      // Delete their invitation (only theirs), so they can be invited again
      await tx
        .delete(tripInvitations)
        .where(
          and(
            eq(tripInvitations.tripId, tripId),
            eq(tripInvitations.invitedUserId, memberIdToRemove),
          ),
        );

      // Tell them they were removed: the one notification about this trip
      // they keep, so it doesn't just vanish from their trips
      return tx
        .insert(notifications)
        .values({
          recipientId: memberIdToRemove,
          actorId: userId,
          type: "trip_member_removed",
          entityType: "trip",
          entityId: String(tripId),
          isRead: false,
        })
        .returning({ id: notifications.id });
    });

    await publishNotifications(created);

    return successResponse(response, {
      message: "Member removed successfully",
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to remove member");
  }
};

/** POST /trips/:id/remove - Remove a completed trip from user's feed */
export const removeTrip = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.tripId);
  const userId = String(request.userId);

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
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

    // Check if user has access (creator or member)
    const isCreator = trip.createdBy === userId;
    const isMember = trip.members.some((member) => member.userId === userId);

    if (!isCreator && !isMember) {
      return errorResponse(response, 403, "You don't have access to this trip");
    }

    // Validate trip is completed
    const status = calculateTripStatus(
      trip.startDate ?? null,
      trip.endDate ?? null,
      trip.cancelledAt ?? null,
    );

    if (status !== "completed") {
      return errorResponse(
        response,
        400,
        "Only completed trips can be removed",
      );
    }

    // Check if already removed
    const existing = await db.query.removedTrips.findFirst({
      where: (rt, { and, eq }) =>
        and(eq(rt.tripId, tripId), eq(rt.userId, userId)),
    });

    if (existing) {
      return errorResponse(response, 400, "Trip already removed");
    }

    // Check if trip is in diary (can't remove if already in diary)
    const inDiary = await db.query.tripsDiary.findFirst({
      where: (d, { and, eq }) =>
        and(eq(d.tripId, tripId), eq(d.userId, userId)),
    });

    if (inDiary) {
      return errorResponse(
        response,
        400,
        "Cannot remove trip that is in your diary",
      );
    }

    // Insert into removed_trips
    const [removed] = await db
      .insert(removedTrips)
      .values({
        userId,
        tripId,
      })
      .returning();

    return successResponse(response, {
      message: "Trip removed from your feed",
      data: removed,
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to remove trip");
  }
};

/** POST /trips/:id/leave - Allow a member to leave a trip */
export const leaveTrip = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const tripId = Number(request.params.id);
  const userId = String(request.userId);

  if (isNaN(tripId)) {
    return errorResponse(response, 400, "Invalid trip ID");
  }

  try {
    // Get trip details with members
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
      with: {
        members: {
          columns: { id: true, userId: true, role: true },
        },
      },
    });

    if (!trip) {
      return errorResponse(response, 404, "Trip not found");
    }

    // Check if user is the creator
    if (trip.createdBy === userId) {
      return errorResponse(
        response,
        400,
        "Trip creator cannot leave the trip. Please delete the trip instead.",
      );
    }

    // Find the user's membership
    const userMembership = trip.members.find((m) => m.userId === userId);

    if (!userMembership) {
      return errorResponse(response, 404, "You are not a member of this trip");
    }

    // Check if user is an admin
    if (userMembership.role === "admin") {
      return errorResponse(
        response,
        403,
        "Admins cannot leave the trip. Please ask the trip creator to remove you.",
      );
    }

    const created = await db.transaction(async (tx) => {
      // Remove the member from the trip
      await tx
        .delete(tripMembers)
        .where(
          and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)),
        );

      await deleteTripRolesFor(tx, userId, tripId);

      // Their notifications about this trip would only lead to a trip they
      // can no longer open
      await deleteTripNotificationsFor(tx, userId, tripId);

      // Create notification for the trip creator
      return tx
        .insert(notifications)
        .values({
          recipientId: trip.createdBy,
          actorId: userId,
          type: "trip_member_left",
          entityType: "trip",
          entityId: String(tripId),
          isRead: false,
        })
        .returning({ id: notifications.id });
    });

    await publishNotifications(created);

    return successResponse(response, {
      message: "You have successfully left the trip",
    });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to leave trip");
  }
};
