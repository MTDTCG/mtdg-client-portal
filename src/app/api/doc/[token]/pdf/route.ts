import { one } from "../../../../../lib/db";
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = await one<any>(`select a.pdf, a.title from agreements a where a.token=$1`, [token]);
  if (!a?.pdf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(a.pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${a.title.replace(/"/g, "")} (signed).pdf"` } });
}
