import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiError } from "./validation";

export function json(data: unknown, init: number | ResponseInit = 200) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) return json({ error: { code: error.code, details: error.details } }, error.status);
  if (error instanceof ZodError) return json({ error: { code: "validation_error", details: error.flatten() } }, 422);
  if (error instanceof Error && /observedAt/.test(error.message)) return json({ error: { code: "invalid_observed_at", message: error.message } }, 422);
  console.error(error);
  return json({ error: { code: "internal_error" } }, 500);
}

export async function withErrors(fn: () => Promise<Response>) {
  try { return await fn(); } catch (error) { return errorResponse(error); }
}
