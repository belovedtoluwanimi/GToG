import "server-only";
import { notFound } from "next/navigation";
import { NotFoundError } from "./errors";

/** Converts ownership failures into a 404 so foreign event ids are indistinguishable from missing ones. */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
}
