import { createUploadthing, type FileRouter } from "uploadthing/express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../utils/auth.ts";
import { db } from "./index.ts";
import { user } from "../db/schema/user.ts";
import { eq } from "drizzle-orm";
import { UploadThingError } from "uploadthing/server";

const f = createUploadthing();

export const uploadRouter = {
  profilePicture: f({
    image: {
      maxFileSize: "4MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!session?.user) {
        throw new UploadThingError("Unauthorized - No valid session");
      }

      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      await db
        .update(user)
        .set({ image: file.ufsUrl })
        .where(eq(user.id, metadata.userId));

      console.log("Profile picture uploaded for user:", metadata.userId);
      console.log("File URL:", file.ufsUrl);

      return { imageUrl: file.ufsUrl };
    }),

  imageUploader: f({
    image: {
      maxFileSize: "4MB",
      maxFileCount: 1,
    },
  }).onUploadComplete((data) => {
    console.log("upload completed", data);
  }),
} satisfies FileRouter;

export type OurFileRouter = typeof uploadRouter;
