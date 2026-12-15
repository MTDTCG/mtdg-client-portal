import { notFound } from "next/navigation";
import { q, one } from "../../../../../lib/db";
import { todayISO, isoDate } from "../../../../../lib/util";
import AgreementForm from "../../../../../components/AgreementForm";
import { saveAgreement } from "../../../actions";

export default async function EditAgreement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await one<any>(`select * from agreements where id=$1`, [Number(id)]);
  if (!a || a.status === "signed") notFound();
  const clients = await q<any>(`select id, company, contact_name from clients order by company`);
  return (
    <div className="stack">
      <div><div className="eyebrow">Edit agreement</div><h1 style={{ marginTop: 6 }}>{a.title}</h1></div>
      {a.status !== "draft" ? <div className="notice small">This was already sent. Saving updates what the client sees at the same link. Send it again if you want them to get a fresh email.</div> : null}
      <AgreementForm clients={clients} action={saveAgreement} today={todayISO()} initial={{ ...a, start_date: a.start_date ? isoDate(a.start_date) : todayISO() }} />
    </div>
  );
}
