// One-shot Supabase project setup through the Management API:
//   1. applies supabase/migrations/*.sql not yet recorded as applied
//   2. deploys the invite-user edge function
//   3. adds the app's reset / invite redirect URLs to the auth allow-list
//
//   npm run setup:supabase
//
// Needs SUPABASE_ACCESS_TOKEN (a personal access token, supabase.com/dashboard/account/tokens)
// and VITE_SUPABASE_URL in .env. Neither value is printed.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const token = process.env.SUPABASE_ACCESS_TOKEN;
const projectUrl = process.env.VITE_SUPABASE_URL;
const ref = projectUrl?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];

if (!token) {
  console.error("SUPABASE_ACCESS_TOKEN is missing from .env.");
  process.exit(1);
}
if (!ref) {
  console.error("VITE_SUPABASE_URL is missing or not a https://<ref>.supabase.co URL.");
  process.exit(1);
}

const API = `https://api.supabase.com/v1/projects/${ref}`;
const headers = { Authorization: `Bearer ${token}` };

async function api(path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const body = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${res.status}: ${body}`);
  return body ? JSON.parse(body) : null;
}

const sql = (query) =>
  api("/database/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

// 1. migrations, tracked per file in a schema the Data API does not expose
await sql(`
  create schema if not exists app_meta;
  create table if not exists app_meta.applied_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  );
`);
const applied = new Set(
  (await sql("select name from app_meta.applied_migrations")).map((r) => r.name),
);
const [{ legacy }] = await sql("select to_regclass('public.tenants') is not null as legacy");
const dir = "supabase/migrations";
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const [index, file] of files.entries()) {
  const record = `insert into app_meta.applied_migrations (name) values ('${file.replace(/'/g, "''")}')`;
  if (applied.has(file)) {
    console.log(`ok  ${file} already applied`);
  } else if (index === 0 && legacy && applied.size === 0) {
    // first migration was applied before tracking existed
    await sql(record);
    console.log(`ok  ${file} already applied (recorded)`);
  } else {
    // one transaction: a failing migration leaves nothing half-applied
    await sql(`begin;\n${readFileSync(join(dir, file), "utf8")}\n;${record};\ncommit;`);
    console.log(`ok  applied ${file}`);
  }
}

// 2. edge function
const form = new FormData();
form.append(
  "metadata",
  JSON.stringify({ name: "invite-user", entrypoint_path: "index.ts", verify_jwt: true }),
);
form.append(
  "file",
  new Blob([readFileSync("supabase/functions/invite-user/index.ts")], {
    type: "application/typescript",
  }),
  "index.ts",
);
await api("/functions/deploy?slug=invite-user", { method: "POST", body: form });
console.log("ok  deployed invite-user");

// 3. auth redirect URLs (merged into whatever is already configured)
const wanted = [
  "http://localhost:8081/**",
  "http://127.0.0.1:8081/**",
  "https://optimile-dispatch-compass.lovable.app/**",
];
const auth = await api("/config/auth");
const current = (auth.uri_allow_list ?? "").split(",").filter(Boolean);
const merged = [...new Set([...current, ...wanted])];
if (merged.length !== current.length) {
  await api("/config/auth", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uri_allow_list: merged.join(",") }),
  });
}
console.log(`ok  redirect URLs (${merged.length} allowed)`);
console.log(`    site URL is ${auth.site_url} (change it in the dashboard if needed)`);
