import { q } from "../../../../lib/db";
import { todayISO } from "../../../../lib/util";
import InvoiceForm from "../../../../components/InvoiceForm";
import { saveInvoice } from "../../actions";
export default async function NewInvoice() {
  const clients = await q<any>(`select id, company from clients order by company`);
  return (<div className="stack"><div><div className="eyebrow">New invoice</div><h1 style={{ marginTop: 6 }}>One-off invoice</h1>
    <p className="muted">Invoices from agreements are created for you. Use this for extra work or anything outside a contract.</p></div>
    <InvoiceForm clients={clients} action={saveInvoice} today={todayISO()} /></div>);
}
