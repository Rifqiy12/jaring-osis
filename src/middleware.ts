import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const isProd = process.env.NODE_ENV === "production";
  const proto = req.headers.get("x-forwarded-proto");

  // Force HTTPS redirect in production
  if (isProd && proto && proto !== "https") {
    const httpsUrl = req.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  const res = NextResponse.next();

  const publicMediaOrigin = process.env.STORAGE_PUBLIC_BASE_URL || "";
  const imgSrc = ["'self'", "data:", "blob:", publicMediaOrigin]
    .filter(Boolean)
    .join(" ");

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    `img-src ${imgSrc}`,
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  if (isProd) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
