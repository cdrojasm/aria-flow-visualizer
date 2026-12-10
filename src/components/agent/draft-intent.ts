// Decides, from the user's own words, which draft the assistant should create
// right after the message is sent. Returns null for plain conversation, so a
// question never produces a proposal.

export type InferredDraftKind =
  | "feature"
  | "modus_operandi"
  | "taxonomy"
  | "similar_case"
  | "flag"
  | "watchlist"
  | "dataset_empty"
  | "alert_schema_field"
  | "catalog_entry"
  | "channel"
  | "configuration";

const CREATE_VERB =
  /\b(crea|crear|creame|cree|genera|generar|generame|arma|armar|redacta|redactar|propon|proponer|propone|agrega|agregar|anade|anadir|registra|registrar|necesito|quiero|haz|hacer|dame)\b/;

// Most specific first: "un modus operandi para el canal X" is a modus operandi.
const KINDS: [InferredDraftKind, RegExp][] = [
  ["feature", /\b(features?|variables? (del|de|para el) modelo|variables? del historial)\b/],
  ["modus_operandi", /\bmodus\b|modalidad(es)? de fraude/],
  ["taxonomy", /taxonom/],
  ["similar_case", /casos? similar(es)?/],
  ["flag", /\b(flags?|banderas?)\b/],
  ["watchlist", /lista (blanca|negra|de vigilancia|de control)|watchlist/],
  ["dataset_empty", /dataset vacio/],
  ["alert_schema_field", /campo (nuevo )?(del|de|en el) esquema/],
  ["catalog_entry", /catalogo/],
  ["channel", /\b(canal|segmento)\b/],
  [
    "configuration",
    /(cambios?|ajustes?) (de|en la) configuracion|configuracion del (agente|segmento)|rubrica/,
  ],
];

function plain(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function inferDraftKind(text: string): InferredDraftKind | null {
  const normalized = plain(text);
  if (!CREATE_VERB.test(normalized)) return null;
  return KINDS.find(([, pattern]) => pattern.test(normalized))?.[0] ?? null;
}
