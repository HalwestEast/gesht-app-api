import { and, eq } from "drizzle-orm";
import {
  notifications,
  tripInvitations,
  tripMembers,
  trips,
  user as users,
} from "../db/schema/index.js";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { publishNotifications } from "../realtime/liveNotifications.ts";

/** GET /invites - List pending invites for logged-in user */
export const getInvites = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;

  try {
    const invites = await db.query.tripInvitations.findMany({
      where: (inv, { eq }) => eq(inv.invitedBy, String(req.userId)),
      with: {
        trip: true,
        invitedByUser: { columns: { id: true, name: true, email: true } },
        invitedUser: { columns: { id: true, name: true, email: true } },
      },
    });

    return successResponse(response, { data: invites });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to fetch invites");
  }
};

/** POST /trips/:tripId/invite - Send an invite */
export const sendInvite = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const tripId = Number(req.params.tripId);
  const invitedUserId = String(req.body.invitedUserId);
  const inviterId = String(req.userId);

  try {
    const trip = await db.query.trips.findFirst({
      where: (t, { eq }) => eq(t.id, tripId),
    });
    if (!trip || trip.deletedAt)
      return errorResponse(response, 404, "Trip not found");

    if (trip.createdBy !== inviterId)
      return errorResponse(response, 403, "Not allowed to invite users");

    const followsRelation = await db.query.follows.findFirst({
      where: (f, { and, eq }) =>
        and(eq(f.followerId, inviterId), eq(f.followingId, invitedUserId)),
    });

    if (!followsRelation)
      return errorResponse(
        response,
        403,
        "You can only invite users you follow",
      );

    const existingInvite = await db.query.tripInvitations.findFirst({
      where: (inv, { and, eq }) =>
        and(eq(inv.tripId, tripId), eq(inv.invitedUserId, invitedUserId)),
    });

    if (existingInvite)
      return errorResponse(response, 400, "User is already invited");

    let inviteNotifications: { id: number }[] = [];

    const result = await db.transaction(async (tx) => {
      const [newInvite] = await tx
        .insert(tripInvitations)
        .values({
          tripId,
          invitedBy: inviterId,
          invitedUserId,
          status: "pending",
        })
        .returning();

      if (!newInvite) {
        throw new Error("Failed to create invite");
      }

      // Create notification for the invited user
      inviteNotifications = await tx
        .insert(notifications)
        .values({
          recipientId: invitedUserId,
          actorId: inviterId,
          type: "trip_invite",
          entityType: "trip_invitation",
          entityId: String(newInvite.id),
          isRead: false,
        })
        .returning({ id: notifications.id });

      return newInvite;
    });

    await publishNotifications(inviteNotifications);

    return successResponse(response, { data: result });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to send invite");
  }
};

/** POST /invites/:inviteId/respond - Accept or reject an invite */
export const respondInvite = async (
  request: AuthenticatedRequest,
  response: Response,
) => {
  const req = request;
  const inviteId = Number(req.params.inviteId);
  const { status } = req.body; // "accepted" or "rejected"
  const userId = String(req.userId);

  if (!["accepted", "rejected"].includes(status))
    return errorResponse(response, 400, "Invalid status");

  try {
    const invite = await db.query.tripInvitations.findFirst({
      where: (i, { eq }) => eq(i.id, inviteId),
    });
    if (!invite) return errorResponse(response, 404, "Invite not found");

    if (invite.invitedUserId !== userId)
      return errorResponse(response, 403, "Not allowed to respond");

    let joinedNotifications: { id: number }[] = [];

    const updatedInvite = await db.transaction(async (tx) => {
      const updated = await tx
        .update(tripInvitations)
        .set({ status, respondedAt: new Date() })
        .where(eq(tripInvitations.id, inviteId))
        .returning();

      if (status === "accepted") {
        const existingMember = await tx.query.tripMembers.findFirst({
          where: (m, { and, eq }) =>
            and(
              eq(m.tripId, invite.tripId),
              eq(m.userId, invite.invitedUserId),
            ),
        });

        if (!existingMember) {
          await tx.insert(tripMembers).values({
            tripId: invite.tripId,
            userId: invite.invitedUserId,
            role: "member",
          });
        }
      }

      if (status === "accepted") {
        // Get all EXISTING trip members BEFORE adding the new one
        const otherMembers = await tx.query.tripMembers.findMany({
          where: (m, { eq }) => eq(m.tripId, invite.tripId),
        });

        const existingMember = await tx.query.tripMembers.findFirst({
          where: (m, { and, eq }) =>
            and(
              eq(m.tripId, invite.tripId),
              eq(m.userId, invite.invitedUserId),
            ),
        });

        if (!existingMember) {
          await tx.insert(tripMembers).values({
            tripId: invite.tripId,
            userId: invite.invitedUserId,
            role: "member",
          });
        }

        // Get the trip details
        const trip = await tx.query.trips.findFirst({
          where: (t, { eq }) => eq(t.id, invite.tripId),
        });

        // Get the user who just joined
        const joiningUser = await tx.query.user.findFirst({
          where: (u, { eq }) => eq(u.id, userId),
        });

        // Create notifications for all other members (excluding the one who just joined)
        if (trip && joiningUser && otherMembers.length > 0) {
          joinedNotifications = await tx
            .insert(notifications)
            .values(
              otherMembers
                .filter((member) => member.userId !== userId) // Filter out the joining user
                .map((member) => ({
                  recipientId: member.userId,
                  type: "trip_member_joined",
                  entityType: "trip",
                  actorId: userId,
                  entityId: String(invite.tripId),
                  isRead: false,
                })),
            )
            .returning({ id: notifications.id });
        }
      }

      // Mark the invitation notification as read
      await tx
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.recipientId, userId),
            eq(notifications.entityType, "trip_invitation"),
            eq(notifications.entityId, String(inviteId)),
          ),
        );

      return updated[0];
    });

    await publishNotifications(joinedNotifications);

    return successResponse(response, { data: updatedInvite });
  } catch (err) {
    console.error(err);
    return errorResponse(response, 500, "Failed to respond to invite");
  }
};
