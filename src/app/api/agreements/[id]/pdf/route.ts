import { one } from "../../../../../lib/db";
import { isAdmin } from "../../../../../lib/util";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response("Not allowed", { status: 401 });
  const { id } = await params;
  const a = await one<any>(`select a.pdf, a.title, c.company from agreements a join clients c on c.id=a.client_id where a.id=$1`, [Number(id)]);
  if (!a?.pdf) return new Response("Not signed yet", { status: 404 });
  return new Response(new Uint8Array(a.pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${a.title} - ${a.company} (signed).pdf"` } });
}
