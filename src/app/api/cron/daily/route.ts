import { NextResponse } from "next/server";
import { runDaily } from "../../../../lib/flows";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") return NextResponse.json({ error: "Set CRON_SECRET first" }, { status: 401 });
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  return NextResponse.json(await runDaily());
}
