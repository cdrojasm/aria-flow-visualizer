/* Dataset columns that hold unstructured data (JSON documents, free text).
   The backend profiles every column while it analyses a dataset
   (`column_profiles` in the summary); datasets analysed before that have no
   profile, so nothing is flagged for them until they are analysed again. */

export type ColumnProfile = {
  kind: "structured" | "json" | "text";
  avg_length: number;
  max_length: number;
};
export type ColumnProfiles = Record<string, ColumnProfile>;

export const UNSTRUCTURED_LABEL: Record<"json" | "text", string> = {
  json: "JSON",
  text: "texto libre",
};

const normalize = (path: string) =>
  path
    .trim()
    .replace(/^\$\.?/, "")
    .replace(/\[(\d*|\*)\]/g, "")
    .toLowerCase();

/** The profile of a dataset column when it is unstructured, otherwise null. */
export function unstructuredProfile(
  column: string,
  profiles: ColumnProfiles | null | undefined,
): ColumnProfile | null {
  if (!profiles || !column) return null;
  const wanted = normalize(column);
  for (const [name, profile] of Object.entries(profiles)) {
    if (normalize(name) === wanted) return profile.kind === "structured" ? null : profile;
  }
  return null;
}

/** Unstructured columns, largest first (for lists and summaries). */
export function unstructuredColumns(
  profiles: ColumnProfiles | null | undefined,
): { column: string; profile: ColumnProfile }[] {
  return Object.entries(profiles ?? {})
    .filter(([, profile]) => profile.kind !== "structured")
    .map(([column, profile]) => ({ column, profile }))
    .sort((a, b) => b.profile.avg_length - a.profile.avg_length);
}

export function unstructuredReason(profile: ColumnProfile): string {
  return (
    `Contiene ${UNSTRUCTURED_LABEL[profile.kind === "json" ? "json" : "text"]} ` +
    `(${profile.avg_length.toLocaleString("es-CO")} caracteres de media): ` +
    "casi nunca se repite, pesa mucho al entrenar y rara vez aporta señal como variable simple."
  );
}
