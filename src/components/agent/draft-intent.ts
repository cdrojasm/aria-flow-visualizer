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

// "Agrega la cedula 1 a la watchlist X" adds an element to a list that already
// exists: it is not a request for a new watchlist, so nothing is drafted on its
// own and the element button is offered instead.
const ADDS_TO_EXISTING_WATCHLIST =
  /\b(a|en|al) (la |el )?(watchlist|lista (blanca|negra|de vigilancia|de control))\b/;

export function inferDraftKind(text: string): InferredDraftKind | null {
  const normalized = plain(text);
  if (!CREATE_VERB.test(normalized)) return null;
  if (ADDS_TO_EXISTING_WATCHLIST.test(normalized) && !/\b(nueva|nuevo)\b/.test(normalized))
    return null;
  // The thing created is the first noun after the verb: "un red flag para el
  // modus operandi X" is a flag, "un modus operandi para el canal X" a modus.
  const afterVerb = normalized.slice(CREATE_VERB.exec(normalized)?.index ?? 0);
  let best: { kind: InferredDraftKind; at: number } | null = null;
  for (const [kind, pattern] of KINDS) {
    const at = afterVerb.search(pattern);
    if (at >= 0 && (best === null || at < best.at)) best = { kind, at };
  }
  return best?.kind ?? null;
}

// Which draft buttons make sense for a turn: the kinds the user talks about
// (no creation verb needed), or else the ones the answer talks about.
const MENTIONS: [InferredDraftKind | "watchlist_element", RegExp][] = [
  ...KINDS,
  ["watchlist_element", /watchlist|lista (blanca|negra|de vigilancia|de control)/],
  ["alert_schema_field", /esquema/],
  ["configuration", /configuracion|rubrica|umbral|porcentaje de trafico/],
];

export function relevantDraftKinds(userText: string, answerText = ""): Set<string> {
  for (const text of [userText, answerText]) {
    const normalized = plain(text);
    const kinds = MENTIONS.filter(([, pattern]) => pattern.test(normalized)).map(([kind]) => kind);
    if (kinds.length) return new Set(kinds);
  }
  return new Set();
}

// With a draft of that kind already open, "necesito configurar el fallback del
// modus" is about that draft; only an explicit request starts another one.
export function asksForNewDraft(text: string) {
  return /\b(crea\w*|genera\w*|nuev[oa]s?|otr[oa]s?)\b/.test(plain(text));
}
