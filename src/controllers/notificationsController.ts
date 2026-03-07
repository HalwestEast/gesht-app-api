import {
  notifications,
  user as users,
  trips,
  tripInvitations,
} from "../db/schema/index.js";
import { eq, and, inArray } from "drizzle-orm";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";

/** GET /notifications — fetch user notifications */
export const getNotifications = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);

  try {
    const notificationsList = await db.query.notifications.findMany({
      where: (n, { eq }) => eq(n.recipientId, userId),
      with: {
        actor: {
          columns: { id: true, name: true, image: true },
        },
      },
      orderBy: (n, { desc }) => [desc(n.createdAt)],
      limit: 50,
    });

    const tripIds: number[] = [];
    const inviteIds: number[] = [];
    const userIds: string[] = [];

    for (const n of notificationsList) {
      if (n.entityType === "trip") {
        tripIds.push(Number(n.entityId));
      } else if (n.entityType === "trip_invitation") {
        inviteIds.push(Number(n.entityId));
      } else if (n.entityType === "user") {
        userIds.push(String(n.entityId));
      }
    }

    const tripsList = tripIds.length
      ? await db.query.trips.findMany({
          where: (t, { inArray }) => inArray(t.id, tripIds),
          columns: { id: true, title: true, destination: true },
        })
      : [];

    const invitesList = inviteIds.length
      ? await db.query.tripInvitations.findMany({
          where: (i, { inArray }) => inArray(i.id, inviteIds),
          columns: { id: true, status: true, respondedAt: true },
          with: {
            trip: {
              columns: { id: true, title: true, destination: true },
            },
          },
        })
      : [];

    const usersList = userIds.length
      ? await db.query.user.findMany({
          where: (u, { inArray }) => inArray(u.id, userIds),
          columns: { id: true, name: true },
        })
      : [];

    const tripsById = Object.fromEntries(tripsList.map((t) => [t.id, t]));
    const invitesById = Object.fromEntries(invitesList.map((i) => [i.id, i]));
    const usersById = Object.fromEntries(usersList.map((u) => [u.id, u]));

    const data = notificationsList.map((n) => ({
      ...n,
      entity:
        n.entityType === "trip"
          ? (tripsById[Number(n.entityId)] ?? null)
          : n.entityType === "trip_invitation"
            ? (invitesById[Number(n.entityId)] ?? null)
            : n.entityType === "user"
              ? (usersById[String(n.entityId)] ?? null)
              : null,
    }));

    return successResponse(res, data);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch notifications");
  }
};

/** PATCH /notifications/:id/read — mark one as read */
export const markNotificationRead = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);
  const notificationId = Number(req.params.id);

  try {
    const updated = await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.recipientId, userId),
        ),
      )
      .returning({ id: notifications.id });

    if (!updated.length) {
      return errorResponse(res, 404, "Notification not found");
    }

    return successResponse(res, {
      message: "Notification marked as read",
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to update notification");
  }
};
