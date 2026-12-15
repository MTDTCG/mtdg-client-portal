import { redirect } from "next/navigation";
import { checkPassword, setAdminCookie } from "../../lib/util";

async function login(fd: FormData) {
  "use server";
  if (!checkPassword(String(fd.get("password") || ""))) {
    await new Promise((r) => setTimeout(r, 1500)); // slows down password guessing
    redirect("/login?e=1");
  }
  await setAdminCookie();
  redirect("/admin");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "var(--navy)" }}>
      <form action={login} className="card rule" style={{ width: 360 }}>
        <div className="eyebrow">Client portal</div>
        <h2 style={{ margin: "8px 0 18px" }}>Mind the DTC Gap</h2>
        <label className="f" htmlFor="p">Password</label>
        <input id="p" className="i" type="password" name="password" autoFocus />
        {sp.e ? <p className="err">That password didn't work.</p> : null}
        <button className="btn" style={{ marginTop: 16, width: "100%" }}>Sign in</button>
      </form>
    </main>
  );
}
