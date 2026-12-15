import { q } from "../../../../lib/db";
import { todayISO } from "../../../../lib/util";
import AgreementForm from "../../../../components/AgreementForm";
import { saveAgreement } from "../../actions";

export default async function NewAgreement({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const sp = await searchParams;
  const clients = await q<any>(`select id, company, contact_name from clients order by company`);
  return (
    <div className="stack">
      <div><div className="eyebrow">New agreement</div><h1 style={{ marginTop: 6 }}>Build the proposal</h1></div>
      {clients.length === 0 ? <div className="notice">Add a client first. <a href="/admin/clients?back=/admin/agreements/new">Add client</a></div> : null}
      <AgreementForm clients={clients} action={saveAgreement} today={todayISO()} defaultClient={Number(sp.client) || undefined} />
    </div>
  );
}
