const label: Record<string, string> = {
  draft: "Draft", sent: "Awaiting signature", viewed: "Viewed", signed: "Signed", void: "Void",
  scheduled: "Scheduled", open: "Open", processing: "ACH in transit", paid: "Paid", failed: "Failed", overdue: "Overdue",
};
export default function Pill({ s }: { s: string }) {
  return <span className={`pill ${s}`}>{label[s] ?? s}</span>;
}
