import { NextRequest, NextResponse } from "next/server";
import { getAppBaseUrl, isProduction } from "./env";

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    return xff.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow non-browser test clients only when not cross-site; browser mutations always send Origin
    return !secFetchSite || secFetchSite === "same-origin";
  }

  const host = req.headers.get("host");
  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) {
      return true;
    }
    const baseUrl = new URL(getAppBaseUrl());
    return originUrl.origin === baseUrl.origin;
  } catch {
    return false;
  }
}

export function safeJsonError(
  status: number,
  code: string,
  message: string
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    { status }
  );
}

export function handleUnexpectedError(err: unknown): NextResponse {
  if (!isProduction()) {
    console.error("[API_ERROR]", err);
  }
  return safeJsonError(
    500,
    "INTERNAL_ERROR",
    "Terjadi kesalahan internal pada server."
  );
}
