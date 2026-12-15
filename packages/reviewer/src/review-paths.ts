import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import { getDataDir } from "./auth.js";

export const reviewIdSchema = z.uuidv4().toLowerCase().brand<"ReviewId">();

export type ReviewId = z.infer<typeof reviewIdSchema>;

export function generateReviewId(): ReviewId {
  return reviewIdSchema.parse(randomUUID());
}

export function getReviewPaths(reviewId: ReviewId) {
  const dataDir = getDataDir();
  const reviewsDir = join(dataDir, "reviews");
  const reviewDir = join(reviewsDir, reviewId);

  return {
    dataDir,
    reviewsDir,
    reviewDir,
    databasePath: join(reviewDir, "conversation.sqlite"),
    snapshotPath: join(reviewDir, "snapshot"),
  };
}
