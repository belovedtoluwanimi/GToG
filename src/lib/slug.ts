import { randomBytes } from "node:crypto";

export function slugify(input: string): string {
  return (
    input
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "event"
  );
}

export function uniqueSlug(title: string): string {
  return `${slugify(title)}-${randomBytes(3).toString("hex")}`;
}
