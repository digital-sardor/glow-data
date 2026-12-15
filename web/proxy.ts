import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

// Sonner 2.0.8 appends this fixed stylesheet. Its CSP test checks the hash after dependency updates.
const sonnerStyle = "'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY='";
// Sonner attaches an empty style element before adding the text.
const emptyStyle = "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='";

export function proxy(request: NextRequest) {
  // The framework's dev overlay evaluates code to reconstruct stack traces.
  // Verify the enforced policy with next build / next start.
  if (process.env.NODE_ENV === "development") return NextResponse.next();

  const nonce = randomBytes(16).toString("base64");
  const photoOrigin = process.env.PHOTO_ENDPOINT ? new URL(process.env.PHOTO_ENDPOINT).origin : "";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}' ${emptyStyle} ${sonnerStyle}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self'${photoOrigin ? " " + photoOrigin : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-glow-nonce", nonce);
  // Next adds this nonce to its bootstrap and streamed React scripts.
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon.ico|icon.svg|robots.txt|manifest.webmanifest|glow-worker.js|gd-[0-9]+.png).*)"],
};
