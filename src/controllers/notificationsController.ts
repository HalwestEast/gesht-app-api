import {
  notifications,
  user as users,
  trips,
  tripInvitations,
} from "../db/schema/index.js";
import { eq, and, inArray, lt, gt } from "drizzle-orm";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import {
  parsePaginationParams,
  decodeCursor,
  buildCursorWhere,
  buildCursorPage,
} from "../utils/cursorPagination.js";

/** GET /notifications — fetch user notifications with cursor pagination */
export const getNotifications = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);

  const { cursor, limit, direction } = parsePaginationParams(
    req.query as Record<string, unknown>,
  );

  let cursorValue: string | number | null = null;
  if (cursor) {
    cursorValue = decodeCursor(cursor);
    if (cursorValue === null) {
      return errorResponse(res, 400, "Invalid cursor");
    }
  }

  try {
    const notificationsList = await db.query.notifications.findMany({
      where: (n, { eq, and, lt, gt }) => {
        const baseWhere = eq(n.recipientId, userId);
        if (cursorValue == null) return baseWhere;

        const cursorWhere =
          direction === "desc"
            ? lt(n.createdAt, new Date(cursorValue))
            : gt(n.createdAt, new Date(cursorValue));

        return and(baseWhere, cursorWhere);
      },
      with: {
        actor: {
          columns: { id: true, name: true, image: true },
        },
      },
      orderBy: (n, { desc, asc }) =>
        direction === "desc" ? [desc(n.createdAt)] : [asc(n.createdAt)],
      limit: limit + 1,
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

    const [tripsList, invitesList, usersList] = await Promise.all([
      tripIds.length
        ? db.query.trips.findMany({
            where: (t, { inArray }) => inArray(t.id, tripIds),
            columns: { id: true, title: true, destination: true },
          })
        : [],
      inviteIds.length
        ? db.query.tripInvitations.findMany({
            where: (i, { inArray }) => inArray(i.id, inviteIds),
            columns: { id: true, status: true, respondedAt: true },
            with: {
              trip: {
                columns: { id: true, title: true, destination: true },
              },
            },
          })
        : [],
      userIds.length
        ? db.query.user.findMany({
            where: (u, { inArray }) => inArray(u.id, userIds),
            columns: { id: true, name: true },
          })
        : [],
    ]);

    const tripsById = Object.fromEntries(tripsList.map((t) => [t.id, t]));
    const invitesById = Object.fromEntries(invitesList.map((i) => [i.id, i]));
    const usersById = Object.fromEntries(usersList.map((u) => [u.id, u]));

    const shaped = notificationsList.map((n) => ({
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

    const page = buildCursorPage(shaped, limit, (row) => row.createdAt);

    return successResponse(res, page);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch notifications");
  }
};

/** PATCH /notifications/:id/read — mark one notification as read */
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

    return successResponse(res, { message: "Notification marked as read" });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to update notification");
  }
};
