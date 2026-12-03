// NYC Department of Buildings permit records, from NYC Open Data
// ("DOB NOW: Build - Approved Permits", dataset rbx6-tga4). Free, no key.
// A permit is a government record of who is building what at an address, so it
// is stronger evidence for the project checks than a news article.
import type { PermitRecord } from "./types";

const DATASET = "https://data.cityofnewyork.us/resource/rbx6-tga4.json";

const WORDS: Record<string, string> = {
  ST: "STREET", STR: "STREET", AVE: "AVENUE", AV: "AVENUE", BLVD: "BOULEVARD", PKWY: "PARKWAY", PKY: "PARKWAY",
  RD: "ROAD", PL: "PLACE", DR: "DRIVE", LN: "LANE", CT: "COURT", TER: "TERRACE", HWY: "HIGHWAY", EXPY: "EXPRESSWAY", TPKE: "TURNPIKE", SQ: "SQUARE",
  E: "EAST", W: "WEST", N: "NORTH", S: "SOUTH", FT: "FORT", MT: "MOUNT",
};

// "E. 13th St" and "EAST   13 STREET" both become "EAST 13 STREET".
export function streetKey(street: string) {
  return street
    .toUpperCase()
    .replace(/[.,#]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => WORDS[w] ?? w.replace(/^(\d+)(ST|ND|RD|TH)$/, "$1"))
    .join(" ");
}

const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"];
const day = (s?: string) => (s ? s.slice(0, 10) : null);

export interface PermitQuery {
  house_number: string;
  street_name: string;
  zip_code?: string;
  borough?: string;
}

export interface PermitLookup {
  records: PermitRecord[];
  sourceUrl: string;
  // Streets that do have permits at this house number, when the street asked for has none.
  otherStreets: string[];
}

export async function nycPermitLookup(q: PermitQuery): Promise<PermitLookup> {
  const house = q.house_number.trim();
  const zip = q.zip_code?.match(/\d{5}/)?.[0];
  const borough = BOROUGHS.find((b) => b.toLowerCase() === q.borough?.trim().toLowerCase().replace(/^the /, ""));
  if (!house || !q.street_name.trim()) throw new Error("house_number and street_name are required");
  if (!zip && !borough) throw new Error("Give a zip_code or a borough (Manhattan, Brooklyn, Queens, Bronx, Staten Island)");

  // The cited link is kept short and plain so the agent can copy it exactly:
  // a citation that differs by one character is dropped as unretrieved.
  const filter = new URLSearchParams({ house_no: house, ...(zip ? { zip_code: zip } : { borough: borough! }) });
  const sourceUrl = `${DATASET}?${filter}`;
  const res = await fetch(`${sourceUrl}&${new URLSearchParams({ $order: "issued_date DESC", $limit: "1000" })}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`NYC Open Data ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const rows = (await res.json()) as Record<string, string | undefined>[];

  // Same house number and zip can exist on two streets, so match the street
  // here. The match is on whole words: "3 STREET" must not match "13 STREET".
  const want = streetKey(q.street_name);
  const byPermit = new Map<string, PermitRecord>();
  const otherStreets = new Set<string>();
  for (const r of rows) {
    const have = streetKey(r.street_name ?? "");
    if (!have) continue;
    if (!(have === want || have.startsWith(want + " "))) {
      otherStreets.add(have);
      continue;
    }
    const id = r.work_permit ?? `${r.job_filing_number}-${r.work_type}`;
    const issued = day(r.issued_date);
    const expires = day(r.expired_date);
    // The register has one row per renewal. Rows arrive newest first, so the
    // first row seen carries the current status; older rows only widen the dates.
    const prev = byPermit.get(id);
    if (prev) {
      if (issued && (!prev.issued || issued < prev.issued)) prev.issued = issued;
      if (expires && (!prev.expires || expires > prev.expires)) prev.expires = expires;
      continue;
    }
    const cost = Number(r.estimated_job_costs);
    byPermit.set(id, {
      permit: id,
      jobFiling: r.job_filing_number ?? "",
      address: `${r.house_no} ${have}, ${r.borough ?? ""} ${r.zip_code ?? ""}`.trim(),
      workType: r.work_type ?? "",
      permittee: r.applicant_business_name ?? "",
      owner: r.owner_business_name ?? "",
      status: r.permit_status ?? "",
      issued,
      renewed: issued,
      expires,
      estimatedCost: Number.isFinite(cost) && cost > 0 ? cost : null,
      description: (r.job_description ?? "").slice(0, 200),
    });
  }
  // The General Construction permit names the general contractor, so it goes first.
  const gc = (r: PermitRecord) => (r.workType === "General Construction" ? 0 : 1);
  const records = [...byPermit.values()].sort((a, b) => gc(a) - gc(b));
  return { records: records.slice(0, 30), sourceUrl, otherStreets: records.length ? [] : [...otherStreets].slice(0, 10) };
}
