import { NextRequest } from "next/server";
import { handlePortalLogin } from "@/lib/login-handler";

export async function POST(req: NextRequest) {
  return handlePortalLogin(req, "ADMIN_MAIN");
}
