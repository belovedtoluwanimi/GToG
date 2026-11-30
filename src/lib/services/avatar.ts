import "server-only";
import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { images, users } from "../db/schema";
import { sniffImage } from "../image-sniff";
import { UserError } from "../errors";

/** The browser crops and shrinks pictures to 512px before upload, so real ones are far smaller. */
export const AVATAR_MAX_BYTES = 600 * 1024;

/** Stores a new profile picture and deletes the one it replaces. */
export async function setAvatar(db: Database, userId: string, data: Buffer) {
  if (data.length === 0) throw new UserError("Choose a picture to upload.");
  if (data.length > AVATAR_MAX_BYTES) throw new UserError("That picture is too large. Try a smaller one.");
  const contentType = sniffImage(data);
  if (!contentType) throw new UserError("Use a JPEG, PNG or WebP picture.");
  return db.transaction(async (tx) => {
    const [old] = await tx.select({ id: users.avatarImageId }).from(users).where(eq(users.id, userId)).limit(1);
    const [img] = await tx
      .insert(images)
      .values({ ownerId: userId, contentType, byteSize: data.length, data })
      .returning({ id: images.id });
    await tx.update(users).set({ avatarImageId: img.id, updatedAt: new Date() }).where(eq(users.id, userId));
    if (old?.id) await tx.delete(images).where(eq(images.id, old.id));
    return img.id;
  });
}

export async function removeAvatar(db: Database, userId: string) {
  await db.transaction(async (tx) => {
    const [old] = await tx.select({ id: users.avatarImageId }).from(users).where(eq(users.id, userId)).limit(1);
    await tx.update(users).set({ avatarImageId: null, updatedAt: new Date() }).where(eq(users.id, userId));
    if (old?.id) await tx.delete(images).where(eq(images.id, old.id));
  });
}
