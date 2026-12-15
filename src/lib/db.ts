import "server-only";

type Row = Record<string, any>;
type Driver = { query: (text: string, params?: any[]) => Promise<Row[]> };

const g = globalThis as any;

async function makeDriver(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(url, { ssl: "require", max: 3, prepare: false });
    return { query: async (t, p = []) => (await sql.unsafe(t, p as any[])) as unknown as Row[] };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || "./.data/pglite";
  (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  return { query: async (t, p = []) => (await pg.query(t, p)).rows as Row[] };
}

const SCHEMA = `
create table if not exists clients (
  id serial primary key,
  company text not null,
  contact_name text not null,
  contact_title text,
  email text not null,
  address text,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists agreements (
  id serial primary key,
  client_id int not null references clients(id),
  token text not null unique,
  title text not null,
  kind text not null,
  term_months int,
  start_date date,
  fee_cents int not null,
  schedule jsonb not null default '[]',
  payment_terms_days int not null default 15,
  scope text not null default '',
  extra_terms text not null default '',
  client_instructions text not null default '',
  internal_notes text not null default '',
  body text not null default '',
  body_sha256 text,
  status text not null default 'draft',
  provider_signed_at timestamptz,
  sent_at timestamptz,
  viewed_at timestamptz,
  signed_at timestamptz,
  signer_name text,
  signer_title text,
  signer_email text,
  signature_type text,
  signature_data text,
  signer_ip text,
  signer_ua text,
  consent_at timestamptz,
  otp_hash text,
  otp_expires timestamptz,
  otp_attempts int not null default 0,
  email_verified_at timestamptz,
  pdf bytea,
  pdf_sha256 text,
  created_at timestamptz not null default now()
);
create table if not exists invoices (
  id serial primary key,
  number text not null unique,
  client_id int not null references clients(id),
  agreement_id int references agreements(id),
  token text not null unique,
  issue_date date not null,
  due_date date not null,
  status text not null default 'draft',
  items jsonb not null default '[]',
  subtotal_cents int not null,
  fee_cents int not null default 0,
  paid_cents int not null default 0,
  method text,
  card_funding text,
  memo text not null default '',
  stripe_ref text,
  sent_at timestamptz,
  viewed_at timestamptz,
  processing_at timestamptz,
  paid_at timestamptz,
  reminders jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table if not exists events (
  id serial primary key,
  entity text not null,
  entity_id int not null,
  type text not null,
  detail text,
  ip text,
  ua text,
  at timestamptz not null default now()
);
create table if not exists outbox (
  id serial primary key,
  to_email text not null,
  subject text not null,
  html text not null,
  status text not null,
  error text,
  at timestamptz not null default now()
);
create table if not exists counters (name text primary key, value int not null);
`;

async function init(): Promise<Driver> {
  const d = await makeDriver();
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) {
    try {
      await d.query(stmt);
    } catch (e: any) {
      // Two servers starting at once can race to create the same table. If the other one won, carry on.
      if (!["23505", "42P07", "42710"].includes(e?.code)) throw e;
    }
  }
  return d;
}

export async function db(): Promise<Driver> {
  if (!g.__mtdgDb) {
    g.__mtdgDb = init().catch((e) => {
      g.__mtdgDb = null; // let the next request try again instead of failing forever
      throw e;
    });
  }
  return g.__mtdgDb;
}

export async function q<T = Row>(text: string, params: any[] = []): Promise<T[]> {
  return (await (await db()).query(text, params)) as T[];
}
export async function one<T = Row>(text: string, params: any[] = []): Promise<T | null> {
  const r = await q<T>(text, params);
  return r[0] ?? null;
}

export async function nextCounter(name: string): Promise<number> {
  const r = await one<{ value: number }>(
    `insert into counters(name, value) values ($1, 1)
     on conflict (name) do update set value = counters.value + 1 returning value`,
    [name]
  );
  return r!.value;
}

export async function logEvent(
  entity: "agreement" | "invoice" | "client",
  id: number,
  type: string,
  detail?: string,
  meta?: { ip?: string | null; ua?: string | null }
) {
  await q(`insert into events(entity, entity_id, type, detail, ip, ua) values ($1,$2,$3,$4,$5,$6)`, [
    entity, id, type, detail ?? null, meta?.ip ?? null, meta?.ua ?? null,
  ]);
}
