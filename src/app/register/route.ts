import { NextResponse } from "next/server";

// The sign-up page moved to /signup; keep old links working.
export function GET(request: Request) {
  return NextResponse.redirect(new URL("/signup", request.url), 308);
}
