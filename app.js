// ../../../tmp/budget-fix/original/src/storage.mjs
var LEGACY_KEY = "monbudget1";
var STORAGE_KEY = "monbudgetUltimate";
var ROLLBACK_KEY = "monbudgetUltimateRollback";
var SCHEMA_VERSION = 3;
var own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var record = (x) => x !== null && typeof x === "object" && !Array.isArray(x) && (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
var integer = (x) => Number.isSafeInteger(x);
var string = (x) => typeof x === "string";
var usable = (x) => string(x) && x.trim().length > 0;
var date = (x) => string(x) && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
var invalid = (name, i) => new Error(i == null ? `Sauvegarde incompatible : ${name}.` : `Sauvegarde incompatible : ${name}, ligne ${i + 1}.`);
var keysToAvoid = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
function emptyDatabase() {
  return {
    schemaVersion: SCHEMA_VERSION,
    ops: [],
    goals: [],
    accounts: [{ id: "legacy-account-1", name: "Personnel", kind: "Courant", balance: null, date: "" }],
    loans: [],
    rules: {},
    budgets: {},
    investments: [],
    settings: {}
  };
}
function copyPlain(raw) {
  if (typeof raw === "string" || typeof raw === "boolean" || raw === null) return raw;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (Array.isArray(raw)) return raw.map(copyPlain);
  if (!record(raw)) throw invalid("valeur non JSON");
  return Object.fromEntries(Object.keys(raw).flatMap((k) => {
    if (keysToAvoid.has(k)) throw invalid("cl\xE9 r\xE9serv\xE9e");
    return raw[k] === void 0 ? [] : [[k, copyPlain(raw[k])]];
  }));
}
function keepIds(rows, label, prefix, protectedIds = []) {
  const claimed = /* @__PURE__ */ new Set(), reserved = /* @__PURE__ */ new Set([...protectedIds, ...rows.filter(record).map((x) => x.id).filter(usable)]);
  return rows.map((row, i) => {
    if (!record(row)) throw invalid(label, i);
    let id = row.id;
    if (!usable(id) || claimed.has(id)) {
      let n = i + 1;
      do {
        id = `${prefix}-${n++}`;
      } while (claimed.has(id) || reserved.has(id));
    }
    claimed.add(id);
    return { ...row, id };
  });
}
function requireArray(db2, key, required2 = false) {
  if (!own(db2, key) || db2[key] == null) {
    if (required2) throw invalid(`liste \xAB ${key} \xBB manquante`);
    return [];
  }
  if (!Array.isArray(db2[key])) throw invalid(`liste \xAB ${key} \xBB invalide`);
  return db2[key];
}
function requireRecord(db2, key) {
  if (!own(db2, key) || db2[key] == null) return {};
  if (!record(db2[key])) throw invalid(`objet \xAB ${key} \xBB invalide`);
  return db2[key];
}
function normalizeDatabase(raw) {
  if (!record(raw)) throw invalid("format JSON non reconnu");
  if (own(raw, "schemaVersion") && raw.schemaVersion !== SCHEMA_VERSION) {
    throw invalid(`version ${String(raw.schemaVersion)} non prise en charge`);
  }
  const db2 = copyPlain(raw);
  const ops2 = keepIds(requireArray(db2, "ops", true), "op\xE9ration invalide", "legacy-op");
  const explicitAccounts = new Set(ops2.map((o) => o.accountId).filter(usable));
  const accounts = keepIds(requireArray(db2, "accounts"), "compte invalide", "legacy-account", explicitAccounts);
  const accountById = /* @__PURE__ */ new Map(), accountByName = /* @__PURE__ */ new Map();
  const addAccount = (a) => {
    accounts.push(a);
    accountById.set(a.id, a);
    if (!accountByName.has(a.name)) accountByName.set(a.name, a);
    return a;
  };
  accounts.forEach((a, i) => {
    if (!string(a.name) || a.kind != null && !string(a.kind) || a.balance != null && !integer(a.balance) || a.date != null && a.date !== "" && !date(a.date)) throw invalid("compte invalide", i);
    a.kind ??= "Courant";
    a.balance ??= null;
    a.date ??= "";
    accountById.set(a.id, a);
    if (!accountByName.has(a.name)) accountByName.set(a.name, a);
  });
  let nextAccount = 1;
  const makeAccount = (name, preferredId) => {
    let id = preferredId;
    if (!id) {
      do {
        id = `legacy-account-${nextAccount++}`;
      } while (accountById.has(id) || explicitAccounts.has(id));
    }
    return addAccount({ id, name, kind: "Courant", balance: null, date: "" });
  };
  if (!accounts.length && !explicitAccounts.size) makeAccount("Personnel");
  ops2.forEach((o, i) => {
    if (!string(o.name) || !["in", "out"].includes(o.type) || !integer(o.amount) || o.amount <= 0 || !date(o.date) || !string(o.cat) || typeof o.repeat !== "boolean" || !string(o.owner) && !usable(o.accountId) || o.transferId != null && !usable(o.transferId)) {
      throw invalid("op\xE9ration invalide", i);
    }
    if (usable(o.accountId) && !accountById.has(o.accountId)) {
      makeAccount(o.owner || "Compte sans nom", o.accountId);
    }
  });
  ops2.forEach((o) => {
    const a = accountById.get(o.accountId) || accountByName.get(o.owner) || makeAccount(o.owner);
    o.accountId = a.id;
    o.owner ??= a.name;
  });
  const goals = keepIds(requireArray(db2, "goals", true), "objectif invalide", "legacy-goal");
  goals.forEach((g, i) => {
    if (!string(g.name) || !integer(g.target) || g.target <= 0 || !integer(g.saved) || g.saved < 0) {
      throw invalid("objectif invalide", i);
    }
  });
  const loans = keepIds(requireArray(db2, "loans"), "cr\xE9dit invalide", "legacy-loan");
  loans.forEach((l, i) => {
    if (!string(l.name) || !integer(l.remaining) || l.remaining < 0 || !integer(l.monthly) || l.monthly < 0 || !integer(l.day) || l.day < 1 || l.day > 31) throw invalid("cr\xE9dit invalide", i);
  });
  const investments = keepIds(requireArray(db2, "investments"), "placement invalide", "investment");
  investments.forEach((x, i) => {
    if (!string(x.name)) throw invalid("placement invalide", i);
    for (const k of ["cost", "value", "invested", "currentValue"]) {
      if (x[k] != null && (!integer(x[k]) || x[k] < 0)) throw invalid("montant du placement invalide", i);
    }
    if (x.date != null && x.date !== "" && !date(x.date)) throw invalid("date du placement invalide", i);
  });
  const rules = requireRecord(db2, "rules");
  if (!Object.values(rules).every(string)) throw invalid("cat\xE9gorie apprise invalide");
  const budgets = requireRecord(db2, "budgets");
  if (!Object.values(budgets).every((x) => integer(x) && x >= 0)) throw invalid("montant du budget invalide");
  const settings = requireRecord(db2, "settings");
  return { ...db2, schemaVersion: SCHEMA_VERSION, ops: ops2, goals, accounts, loans, rules, budgets, investments, settings };
}
var previews = /* @__PURE__ */ new WeakMap();
function previewBackup(jsonText) {
  if (!string(jsonText)) throw invalid("texte JSON attendu");
  let raw;
  try {
    raw = JSON.parse(jsonText.trim().replace(/^\uFEFF/, ""));
  } catch {
    throw invalid("fichier JSON illisible");
  }
  const db2 = normalizeDatabase(raw);
  const counts = Object.fromEntries(["ops", "goals", "accounts", "loans", "budgets", "investments"].map((k) => [
    k,
    Array.isArray(db2[k]) ? db2[k].length : Object.keys(db2[k]).length
  ]));
  const result = { db: db2, counts, version: raw.schemaVersion == null ? "2.2" : SCHEMA_VERSION };
  previews.set(result, JSON.stringify(db2));
  return result;
}
function exportBackup(db2) {
  return JSON.stringify(normalizeDatabase(db2), null, 2);
}
var observed = /* @__PURE__ */ new WeakMap();
var stale = () => new Error("Donn\xE9es modifi\xE9es dans un autre onglet. Recharge l\u2019application avant de r\xE9essayer.");
function activeStorage(storage) {
  if (storage) return storage;
  if (!globalThis.localStorage) throw new Error("Stockage local indisponible.");
  return globalThis.localStorage;
}
function loadDatabase(storage) {
  try {
    const target = activeStorage(storage);
    let warning;
    const ultimateRaw = target.getItem(STORAGE_KEY);
    const legacyRaw = ultimateRaw === null ? target.getItem(LEGACY_KEY) : null;
    observed.set(target, { ultimateRaw, legacyRaw, valid: ultimateRaw === null });
    const run = (k, source) => {
      const raw = source === "ultimate" ? ultimateRaw : ultimateRaw === null ? legacyRaw : target.getItem(k);
      if (raw === null) return null;
      try {
        const db2 = previewBackup(raw).db;
        if (source === "ultimate") observed.get(target).valid = true;
        return { db: db2, source, warning };
      } catch {
        warning = source === "ultimate" ? "La base Ultimate stock\xE9e ne peut pas \xEAtre ouverte. Elle n\u2019a pas \xE9t\xE9 modifi\xE9e. Restaure une sauvegarde JSON valide pour la remplacer." : warning || "La base V2.2 stock\xE9e ne peut pas \xEAtre ouverte. Elle n\u2019a pas \xE9t\xE9 modifi\xE9e.";
      }
      return null;
    };
    return run(STORAGE_KEY, "ultimate") || run(LEGACY_KEY, "legacy") || { db: emptyDatabase(), source: "empty", warning };
  } catch {
    return { db: emptyDatabase(), source: "empty", warning: "Stockage local indisponible. Exporte une sauvegarde avant de quitter." };
  }
}
function saveDatabase(db2, storage) {
  const target = activeStorage(storage);
  const snapshot = JSON.stringify(normalizeDatabase(db2));
  const old = target.getItem(STORAGE_KEY), seen = observed.get(target);
  if (seen && (old !== seen.ultimateRaw || old === null && target.getItem(LEGACY_KEY) !== seen.legacyRaw)) throw stale();
  if (old !== null && !seen?.valid) {
    try {
      previewBackup(old);
    } catch {
      throw new Error("Base Ultimate illisible : enregistrement bloqu\xE9. Restaure une sauvegarde JSON valide.");
    }
  }
  target.setItem(STORAGE_KEY, snapshot);
  observed.set(target, { ultimateRaw: snapshot, legacyRaw: null, valid: true });
  return db2;
}
function replaceDatabase(target, next, rollback) {
  const oldRollback = target.getItem(ROLLBACK_KEY);
  if (rollback !== null) target.setItem(ROLLBACK_KEY, rollback);
  try {
    target.setItem(STORAGE_KEY, next);
  } catch (error) {
    try {
      if (oldRollback === null) target.removeItem(ROLLBACK_KEY);
      else target.setItem(ROLLBACK_KEY, oldRollback);
    } catch {
    }
    throw error;
  }
}
function restoreBackup(previewOrJson, storage) {
  const target = activeStorage(storage);
  const preview = string(previewOrJson) ? previewBackup(previewOrJson) : previewOrJson;
  const snapshot = previews.get(preview);
  if (!snapshot) throw new Error("V\xE9rifie la sauvegarde avant de confirmer la restauration.");
  const stored = target.getItem(STORAGE_KEY), seen = observed.get(target);
  if (seen && (stored !== seen.ultimateRaw || stored === null && target.getItem(LEGACY_KEY) !== seen.legacyRaw)) throw stale();
  const current = loadDatabase(target);
  const rollback = current.source !== "empty" ? JSON.stringify(current.db) : stored === null ? JSON.stringify(current.db) : target.getItem(ROLLBACK_KEY) === null ? stored : null;
  replaceDatabase(target, snapshot, rollback);
  observed.set(target, { ultimateRaw: snapshot, legacyRaw: null, valid: true });
  return JSON.parse(snapshot);
}
function rollbackDatabase(storage) {
  const target = activeStorage(storage);
  const raw = target.getItem(ROLLBACK_KEY);
  if (raw === null) throw new Error("Aucun point de restauration disponible.");
  return restoreBackup(previewBackup(raw), target);
}

// ../../../tmp/budget-fix/original/src/import.mjs
var CATEGORIES = Object.freeze({
  in: Object.freeze(["Salaire", "Primes", "Allocations", "Autres revenus", "Virement interne"]),
  out: Object.freeze(["Logement", "Alimentation", "Transport", "Assurances", "Abonnements", "Loisirs", "Sant\xE9", "Imp\xF4ts", "\xC9pargne", "Cr\xE9dits", "Virement interne", "Autres"])
});
var normalizeText = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function ruleKey(name, type) {
  return type + "|" + normalizeText(name).replace(/\b\d+[\/.-]\d+(?:[\/.-]\d+)?\b/g, "").replace(/\b\d{4,}\b/g, "").replace(/\s+/g, " ").trim();
}
function merchantKey(name, type) {
  const clean = ruleKey(name, type).slice(type.length + 1).replace(/^(?:(?:achat|paiement|carte|cb|sepa|prelevement|prlv|vir|virement)\b[\s:.-]*)+/, "").replace(/[^\p{L}\d]+/gu, " ").trim();
  return clean.length >= 3 && /\p{L}/u.test(clean) ? type + "~" + clean : null;
}
function learnCategory(rules, operation) {
  const { name, type, cat } = operation ?? {};
  if (!rules || typeof rules !== "object" || !name || !CATEGORIES[type]?.includes?.(cat) || cat === "Virement interne") return rules;
  rules[ruleKey(name, type)] = cat;
  const merchant = merchantKey(name, type);
  if (merchant) rules[merchant] = cat;
  return rules;
}
function guessCategory(name, type, rules = {}) {
  if (type !== "in" && type !== "out") throw TypeError("Type d\u2019op\xE9ration bancaire invalide.");
  const exact = ruleKey(name, type), merchant = merchantKey(name, type);
  for (const key of [exact, merchant]) {
    const learned = key && rules && Object.hasOwn(rules, key) ? rules[key] : null;
    if (learned !== "Virement interne" && CATEGORIES[type]?.includes?.(learned)) return learned;
  }
  const n = normalizeText(name);
  if (type === "in") {
    if (/\b(?:salaire|salaires|paie|payroll|remuneration|traitement)\b/.test(n)) return "Salaire";
    if (/\b(?:prime|primes|interessement|participation)\b/.test(n)) return "Primes";
    if (/\b(?:caf|msa|allocations?|france travail|pole emploi)\b/.test(n)) return "Allocations";
    return "Autres revenus";
  }
  for (const [pattern, category2] of [
    [/\b(?:carrefour|e\.?\s?leclerc|lidl|aldi|auchan|intermarche|super u|monoprix|boulangerie|biocoop)\b/, "Alimentation"],
    [/\b(?:totalenergies|carburant|station|sncf|peage|uber|parking|transport|esso)\b/, "Transport"],
    [/\b(?:assurances?|mutuelle|maif|macif|matmut|allianz|axa)\b/, "Assurances"],
    [/\b(?:netflix|spotify|deezer|disney|canal\+|abonnement|forfait|bouygues telecom|sfr|free mobile)\b/, "Abonnements"],
    [/\b(?:loyer|edf|engie|veolia|eau potable|syndic)\b/, "Logement"],
    [/\b(?:pharmacie|medecin|dentiste|doctolib|opticien)\b/, "Sant\xE9"],
    [/\b(?:impots?|dgfip|tresor public)\b/, "Imp\xF4ts"],
    [/\b(?:pret|credit immobilier|mensualite|echeance emprunt)\b/, "Cr\xE9dits"],
    [/\b(?:cinema|theatre|concert|musee|fnac|decathlon)\b/, "Loisirs"]
  ]) if (pattern.test(n)) return category2;
  return "Autres";
}
function parseMoney(value) {
  let s = String(value ?? "").trim().replace(/\u2212/g, "-");
  if (!s) return null;
  let sign2 = 1;
  if (/^\(.*\)$/.test(s)) {
    sign2 = -1;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^(?:EUR|€)\s*|\s*(?:EUR|€)$/gi, "").trim();
  if (/^[+-]/.test(s)) {
    if (sign2 < 0) return null;
    sign2 = s[0] === "-" ? -1 : 1;
    s = s.slice(1).trim();
  } else if (s.endsWith("-")) {
    if (sign2 < 0) return null;
    sign2 = -1;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/^(?:EUR|€)\s*|\s*(?:EUR|€)$/gi, "").trim();
  if (!s || /^[^\d.,]|[^\d.,]$/.test(s)) return null;
  if (/[\s'’]/.test(s)) {
    if (!/^\d{1,3}(?:[\s'’]\d{3})+(?:[.,]\d{1,2})?$/.test(s)) return null;
    s = s.replace(/[\s'’]/g, "");
  }
  let whole, fraction;
  if (s.includes(",") && s.includes(".")) {
    const decimal = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    const parts = s.split(decimal);
    if (parts.length !== 2 || !new RegExp("^\\d{1,3}(?:\\" + group + "\\d{3})+$").test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
    whole = parts[0].split(group).join("");
    fraction = parts[1];
  } else {
    const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(s);
    if (match) [, whole, fraction = ""] = match;
    else if (/^[1-9]\d{0,2}(?:\.\d{3}){2,}$/.test(s)) {
      whole = s.replace(/\./g, "");
      fraction = "";
    } else return null;
  }
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount === 0 ? 0 : amount * sign2 : null;
}
function parseBankDate(value) {
  const str = String(value ?? "").trim();
  let y, m, d;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(str);
  const french = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})$/.exec(str);
  if (iso) [, y, m, d] = iso;
  else if (french) [, d, m, y] = french;
  else return null;
  y = Number(y.length === 2 ? "20" + y : y);
  m = +m;
  d = +d;
  if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date2 = new Date(Date.UTC(y, m - 1, d));
  return date2.getUTCMonth() === m - 1 && date2.getUTCDate() === d ? date2.toISOString().slice(0, 10) : null;
}
var MAX_BYTES = 16 * 1024 * 1024;
var MAX_RECORDS = 1e5;
var MAX_COLUMNS = 120;
var MAX_VAL = 1e5;
var DELIMITERS = [";", "	", ",", "|"];
var FIELD_NAMES = ["date", "name", "amount", "debit", "credit"];
var emptyMapping = () => Object.fromEntries(FIELD_NAMES.map((name) => [name, -1]));
function decode(input2) {
  if (typeof input2 === "string") {
    if (input2.length > MAX_BYTES) throw Error("Le fichier d\xE9passe la limite de 16 Mo.");
    return input2.replace(/^\uFEFF/, "");
  }
  let bytes;
  if (ArrayBuffer.isView(input2)) bytes = new Uint8Array(input2.buffer, input2.byteOffset, input2.byteLength);
  else if (input2 instanceof ArrayBuffer) bytes = new Uint8Array(input2);
  else throw Error("Impossible de lire ce fichier CSV.");
  if (bytes.length > MAX_BYTES) throw Error("Le fichier d\xE9passe la limite de 16 Mo.");
  if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
function readRows(input2, sep, limit = MAX_RECORDS) {
  const rows = [];
  let fields = [], value = "", quoted = false, closed = false, malformed = false;
  let line2 = 1, start = 1;
  const pushField = () => {
    fields.push(value);
    if (fields.length > MAX_COLUMNS) throw Error("Ce fichier contient trop de colonnes.");
    value = "";
    closed = false;
  };
  const pushRow = () => {
    pushField();
    rows.push({ fields, line: start, malformed });
    fields = [];
    malformed = false;
    start = line2 + 1;
  };
  for (let i = 0; i < input2.length; i++) {
    const c = input2[i];
    if (quoted) {
      if (c === '"') {
        if (input2[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        value += c;
        if (c === "\n" || c === "\r" && input2[i + 1] !== "\n") line2++;
      }
    } else if (c === sep) pushField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && input2[i + 1] === "\n") i++;
      pushRow();
      if (rows.length === limit) return { rows, stopped: i + 1 < input2.length };
      line2++;
    } else if (c === '"' && value.trim() === "" && !closed) {
      value = "";
      quoted = true;
    } else if (closed) {
      if (!/\s/.test(c)) {
        malformed = true;
        value += c;
      }
    } else value += c;
    if (value.length > MAX_VAL) throw Error("Une cellule d\xE9passe la taille maximale autoris\xE9e.");
  }
  if (quoted) malformed = true;
  if (value || fields.length || closed || malformed) pushRow();
  return { rows, stopped: false };
}
function mapHeader(fields) {
  const heads = fields.map((v) => normalizeText(v).replace(/[’']/g, " ").replace(/\s+/g, " "));
  const find = (regex) => heads.findIndex((v) => regex.test(v));
  const date2 = [
    /\bdate\b.*\b(?:operation|transaction|comptable|mouvement)/,
    /\bdate\b(?!.*\b(?:valeur|solde))/,
    /\bdate\b/
  ].map(find).find((i) => i >= 0) ?? -1;
  let name = find(/\b(?:libelle|description|intitule|detail|designation|commentaire)\b/);
  if (name < 0) name = heads.findIndex((v, i) => i !== date2 && !/\bdate\b/.test(v) && /\b(?:operation|nature|transaction)\b/.test(v));
  const debit = find(/\bdebits?\b/), credit = find(/\bcredits?\b/);
  const amount = debit >= 0 || credit >= 0 ? -1 : find(/(?:^|\b)(?:montant|amount|somme)(?:\b|$)/);
  return { date: date2, name, amount, debit, credit };
}
function viable(m, count) {
  const valid = (i) => Number.isInteger(i) && i >= 0 && i < count;
  if (!valid(m.date) || !valid(m.name) || m.date === m.name) return false;
  const amounts = valid(m.amount) ? [m.amount] : [m.debit, m.credit].filter(valid);
  const all = [m.date, m.name, ...amounts];
  return amounts.length > 0 && new Set(all).size === all.length;
}
function chooseDialect(input2, config) {
  const sample = input2.slice(0, 262144);
  const candidates = config?.delimiter === void 0 ? DELIMITERS : [config.delimiter];
  let selected = null;
  for (const delimiter of candidates) {
    if (!DELIMITERS.includes(delimiter)) throw Error("S\xE9parateur CSV non pris en charge.");
    let preview;
    try {
      preview = readRows(sample, delimiter, 100).rows;
    } catch (error) {
      if (candidates.length === 1) throw error;
      else continue;
    }
    const considered = config?.headerIndex === void 0 ? preview : preview.slice(config.headerIndex, config.headerIndex + 1);
    let best = null;
    for (let index = 0; index < considered.length; index++) {
      const row = considered[index], headerIndex = config?.headerIndex ?? index;
      if (row.malformed || row.fields.length < 2) continue;
      const auto = mapHeader(row.fields);
      const map = config ? { ...auto, ...Object.fromEntries(FIELD_NAMES.filter((k) => Object.hasOwn(config, k)).map((k) => [k, config[k]])) } : auto;
      for (const key of FIELD_NAMES) {
        if (!Number.isInteger(map[key]) || map[key] < 0 || map[key] >= row.fields.length) map[key] = -1;
      }
      const matches = FIELD_NAMES.filter((k) => Number.isInteger(map[k]) && map[k] >= 0).length;
      const score = (viable(map, row.fields.length) ? 1e3 : 0) + 10 * matches + Math.min(row.fields.length, 20) / 100 - index / 1e3;
      if (!best || score > best.score) best = { delimiter, headerIndex, mapping: map, score };
    }
    if (best && (!selected || best.score > selected.score)) selected = best;
  }
  return selected;
}
function amountFor(fields, mapping) {
  const { amount, debit, credit } = mapping;
  if (amount >= 0) return parseMoney(fields[amount]);
  const d = debit >= 0 ? fields[debit] : "", c = credit >= 0 ? fields[credit] : "";
  const blank = (v) => /^(?:[-–—])?$/.test(String(v ?? "").trim());
  const out = blank(d) ? 0 : parseMoney(d);
  const incoming = blank(c) ? 0 : parseMoney(c);
  if (out === null || incoming === null || out && incoming) return null;
  return Math.abs(incoming) - Math.abs(out);
}
function normalizedOperationName(name) {
  return normalizeText(name).replace(/\s+/gu, " ");
}
function fingerprint(op) {
  return JSON.stringify([op.date, normalizedOperationName(op.name), op.type, op.amount]);
}
function accountMatches(op, accountId, owner) {
  if (op.accountId != null && op.accountId !== "") return op.accountId === accountId;
  return op.owner != null && owner != null && op.owner === owner;
}
function hash(value) {
  let a = 2166136261, b = 2654435769;
  for (let i = 0; i < value.length; i++) {
    const char = value.charCodeAt(i);
    a = Math.imul(a ^ char, 16777619);
    b = Math.imul(b ^ char, 1540483477);
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}
function parseImport(buffer, { accountId = "", owner = "", rules = {}, existing = [], mapping } = {}) {
  const input2 = decode(buffer);
  if (!input2.trim()) throw Error("Le fichier CSV est vide.");
  if (/^(?:%PDF|PK\u0003\u0004|\u0000)|<html\b|<!doctype html/i.test(input2.slice(0, 100)) || input2.includes("\0")) {
    throw Error("Ce fichier n\u2019est pas un CSV texte. T\xE9l\xE9charge les op\xE9rations au format CSV.");
  }
  if (mapping?.headerIndex !== void 0 && (!Number.isInteger(mapping.headerIndex) || mapping.headerIndex < 0 || mapping.headerIndex >= 100)) {
    throw Error("Choisis la ligne d\u2019en-t\xEAte parmi les 100 premi\xE8res lignes.");
  }
  const selected = chooseDialect(input2, mapping);
  const result = {
    rows: [],
    skipped: 0,
    invalid: 0,
    duplicates: [],
    invalidRows: [],
    months: [],
    columns: [],
    mapping: emptyMapping(),
    headerIndex: 0,
    delimiter: ";",
    headerChoices: [],
    needsMapping: true,
    total: 0
  };
  if (!selected) return result;
  const { delimiter, headerIndex } = selected;
  const { rows, stopped } = readRows(input2, delimiter);
  if (stopped) throw Error("Ce fichier d\xE9passe la limite de 100 000 lignes CSV.");
  const columns = rows[headerIndex]?.fields ?? [];
  Object.assign(result, {
    columns,
    mapping: selected.mapping,
    headerIndex,
    delimiter,
    headerChoices: rows.slice(0, 100).map((row) => row.fields.map((v) => v.slice(0, 70))),
    needsMapping: !viable(selected.mapping, columns.length)
  });
  if (result.needsMapping) return result;
  const known = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Map(), months = /* @__PURE__ */ new Set();
  const ids = new Set(existing.map((op) => op.id));
  for (const op of existing) {
    if (op.repeat || !accountMatches(op, accountId, owner)) continue;
    const key = typeof op.bankFingerprint === "string" ? op.bankFingerprint : fingerprint(op);
    known.set(key, (known.get(key) ?? 0) + 1);
  }
  for (const { fields, line: line2, malformed } of rows.slice(headerIndex + 1)) {
    if (!fields.some((v) => v.trim())) continue;
    result.total++;
    const date2 = parseBankDate(fields[selected.mapping.date]);
    const name = (fields[selected.mapping.name] ?? "").replace(/\s+/gu, " ").trim();
    const money2 = amountFor(fields, selected.mapping);
    if (malformed || !date2 || !name || !money2) {
      result.invalid++;
      if (result.invalidRows.length < 100) {
        result.invalidRows.push({ line: line2, reason: malformed ? "Guillemets CSV mal ferm\xE9s" : !date2 ? "Date non reconnue" : !name ? "Libell\xE9 vide" : "Montant nul ou non reconnu" });
      }
      continue;
    }
    const type = money2 > 0 ? "in" : "out";
    const operation = { date: date2, name, type, amount: Math.abs(money2), cat: guessCategory(name, type, rules), owner, accountId, repeat: false };
    const key = fingerprint(operation), nth = (seen.get(key) ?? 0) + 1;
    seen.set(key, nth);
    operation.bankFingerprint = key;
    months.add(date2.slice(0, 7));
    let n = nth;
    let id = "bank-" + hash(JSON.stringify([accountId || owner, key, n]));
    if (nth <= (known.get(key) ?? 0)) {
      result.skipped++;
      result.duplicates.push({ ...operation, id: "review-" + id });
      continue;
    }
    while (ids.has(id)) id = "bank-" + hash(JSON.stringify([accountId || owner, key, ++n]));
    ids.add(id);
    result.rows.push({ ...operation, id });
  }
  result.months = [...months].sort();
  return result;
}

// ../../../tmp/budget-fix/original/src/analytics.mjs
var MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
var DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/;
var monthOf = (op) => op.date.slice(0, 7);
var validMonth = (month2) => typeof month2 === "string" && MONTH_RE.test(month2) && Number(month2.slice(0, 4)) > 0;
var validDate = (date2) => typeof date2 === "string" && DATE_RE.test(date2) && !date2.startsWith("0000-") && Number.isFinite(Date.parse(date2)) && new Date(date2).toISOString().slice(0, 10) === date2;
var validOp = (op) => op && validDate(op.date) && Number.isSafeInteger(op.amount) && op.amount > 0 && (op.type === "in" || op.type === "out");
var account = (op) => String(op.accountId ?? "");
var category = (op) => String(op.cat || (op.type === "in" ? "Autres revenus" : "Autres"));
var normalize = (str) => String(str ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
var memoToken = (str) => normalize(str).replace(/\b\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?\b/g, " ").replace(/\b\d{4,}\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
var memoKey = (op) => JSON.stringify([account(op), op.type, memoToken(op.name)]);
var dateValue = (date2) => Date.parse(date2) / 864e5;
var median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b), m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : Math.round((sorted[m - 1] + sorted[m]) / 2);
};
function shiftMonth(month2, step) {
  if (!validMonth(month2) || !Number.isSafeInteger(step)) throw new RangeError("Mois invalide.");
  const ordinal = Number(month2.slice(0, 4)) * 12 + Number(month2.slice(5, 7)) - 1 + step;
  const year = Math.floor(ordinal / 12);
  if (year < 1 || year > 9999) throw new RangeError("Mois hors limites.");
  return String(year).padStart(4, "0") + "-" + String(ordinal % 12 + 1).padStart(2, "0");
}
function confirmedOps(ops2) {
  const links = /* @__PURE__ */ new Map(), valid = /* @__PURE__ */ new Set();
  for (const o of ops2) {
    if (!validOp(o) || o.repeat || !o.transferId) continue;
    if (!links.has(o.transferId)) links.set(o.transferId, []);
    links.get(o.transferId).push(o);
  }
  for (const group of links.values()) {
    if (group.length !== 2) continue;
    const [a, b] = group;
    if (a.type !== b.type && a.amount === b.amount && account(a) && account(b) && account(a) !== account(b)) {
      valid.add(a);
      valid.add(b);
    }
  }
  return valid;
}
function monthlyTotals(ops2, month2, accountId = "") {
  if (!validMonth(month2)) throw new RangeError("Mois invalide.");
  const transfers = confirmedOps(ops2);
  const scope = ops2.filter((o) => validOp(o) && (!accountId || account(o) === String(accountId)));
  const booked = scope.filter((o) => !o.repeat && monthOf(o) === month2);
  const bookedKeys = new Set(booked.map(memoKey));
  const result = {
    income: 0,
    expense: 0,
    net: 0,
    categories: /* @__PURE__ */ Object.create(null),
    count: 0,
    transfers: 0,
    accountNet: 0
  };
  for (const o of scope) {
    if (o.repeat ? monthOf(o) > month2 || bookedKeys.has(memoKey(o)) : monthOf(o) !== month2) continue;
    result.count++;
    const direction = o.type === "in" ? 1 : -1;
    result.accountNet += direction * o.amount;
    if (transfers.has(o)) {
      result.transfers++;
      continue;
    }
    if (direction > 0) result.income += o.amount;
    else {
      result.expense += o.amount;
      const cat = category(o);
      result.categories[cat] = (result.categories[cat] || 0) + o.amount;
    }
  }
  result.net = result.income - result.expense;
  return result;
}
var transferLike = (memo) => /\b(vir(?:ement)?s?|transferts?)\b/.test(memo);
var internalLike = (memo) => /\b(livret|epargne|compte a compte|entre comptes|interne)\b/.test(memo);
var neverTransfer = (memo) => /\b(salaire|salaires|paie|paye|caf|remboursement|pret|credit immobilier)\b/.test(memo);
function suggestTransfers(ops2) {
  const buckets = /* @__PURE__ */ new Map(), confirmed = confirmedOps(ops2);
  for (const o of ops2) {
    if (!validOp(o) || !o.id || !account(o) || o.repeat || o.transferId || confirmed.has(o)) continue;
    const memo = memoToken(o.name);
    if (neverTransfer(memo) || normalize(category(o)) === "salaire") continue;
    if (!buckets.has(o.amount)) buckets.set(o.amount, { in: [], out: [] });
    buckets.get(o.amount)[o.type].push({ o, memo, day: dateValue(o.date) });
  }
  const pairs = [];
  for (const { in: incoming, out: outgoing } of buckets.values()) {
    incoming.sort((a, b) => a.day - b.day);
    outgoing.sort((a, b) => a.day - b.day);
    const candidates = /* @__PURE__ */ new Map(), reverse = /* @__PURE__ */ new Map();
    let first = 0;
    for (const a of outgoing) {
      while (first < incoming.length && incoming[first].day < a.day - 3) first++;
      for (let i = first; i < incoming.length && incoming[i].day <= a.day + 3; i++) {
        const b = incoming[i];
        if (account(a.o) === account(b.o) || !(transferLike(a.memo) && transferLike(b.memo) || (internalLike(a.memo) || internalLike(b.memo)) && (transferLike(a.memo) || transferLike(b.memo)))) continue;
        if (!candidates.has(a)) candidates.set(a, { first: b, ambiguous: false });
        else candidates.get(a).ambiguous = true;
        reverse.set(b, Math.min(2, (reverse.get(b) || 0) + 1));
      }
    }
    for (const [a, { first: b, ambiguous }] of candidates) {
      if (ambiguous || reverse.get(b) !== 1) continue;
      pairs.push({ outId: a.o.id, inId: b.o.id, amount: a.o.amount, days: Math.abs(a.day - b.day) });
    }
  }
  return pairs.sort((a, b) => a.days - b.days || b.amount - a.amount || String(a.outId).localeCompare(String(b.outId)));
}
function recurrenceKind(op) {
  const cat = normalize(category(op)), name = memoToken(op.name);
  if (op.type === "in") return /\bsalaires?\b/.test(cat) || /\b(salaires?|paie|paye)\b/.test(name) ? "salary" : "income";
  return /abonnement/.test(cat) || /\b(abonnement|abo|netflix|spotify|deezer|disney|prime video)\b/.test(name) ? "subscription" : "charge";
}
var recurringEligible = (o) => {
  const text = memoToken(o.name), cat = normalize(category(o));
  if (/\b(remboursement|remise cheque|vente|virement interne)\b/.test(text)) return false;
  if (o.type === "in") return recurrenceKind(o) === "salary" || /\b(pension|allocations?|caf|retraite|loyer)\b/.test(text + " " + cat);
  if (recurrenceKind(o) === "subscription") return true;
  return /\b(prlv|prelevement|loyer|assurance|mutuelle|edf|engie|eau|internet|electricite|cotisation|mensualite|credit|financement|impots?)\b/.test(text + " " + cat);
};
function detectRecurring(ops2, asOfMonth) {
  if (!validMonth(asOfMonth)) {
    if (asOfMonth !== void 0) throw new RangeError("Mois invalide.");
    asOfMonth = ops2.filter(validOp).map(monthOf).sort().at(-1);
    if (!asOfMonth) return [];
  }
  const confirmed = confirmedOps(ops2);
  const groups = /* @__PURE__ */ new Map(), manual = /* @__PURE__ */ new Set();
  const recent = shiftMonth(asOfMonth, -5);
  for (const o of ops2) {
    if (!validOp(o) || confirmed.has(o) || monthOf(o) > asOfMonth) continue;
    const key = memoKey(o);
    if (o.repeat) {
      manual.add(key);
      continue;
    }
    if (monthOf(o) < recent || !memoToken(o.name) || !recurringEligible(o)) continue;
    if (!groups.has(key)) groups.set(key, /* @__PURE__ */ new Map());
    const months = groups.get(key), month2 = monthOf(o);
    if (!months.has(month2)) months.set(month2, []);
    months.get(month2).push(o);
  }
  const signals = [];
  for (const [key, history] of groups) {
    if (manual.has(key) || history.size < 3) continue;
    const months = [...history.keys()].sort(), lastMonth = months.at(-1);
    if (lastMonth < shiftMonth(asOfMonth, -1)) continue;
    const records = months.map((month2) => history.get(month2));
    if (records.some((group) => group.length !== 1)) continue;
    const values = records.map(([op]) => op.amount), amount = median(values);
    const latest = records.at(-1)[0], kind = recurrenceKind(latest);
    const maxVariation = kind === "subscription" ? 0.15 : kind === "salary" ? 0.3 : 0.35;
    if (values.some((v) => Math.abs(v - amount) > Math.max(100, amount * maxVariation))) continue;
    const streak = months.slice(-3);
    if (shiftMonth(streak[0], 1) !== streak[1] || shiftMonth(streak[1], 1) !== streak[2]) continue;
    const dateDays = records.map(([o]) => Number(o.date.slice(8)));
    const cappedDays = dateDays.map((day) => Math.min(day, 28));
    if (Math.max(...cappedDays) - Math.min(...cappedDays) > 10) continue;
    signals.push({
      key,
      name: latest.name,
      type: latest.type,
      cat: category(latest),
      accountId: account(latest),
      amount,
      months: history.size,
      lastDate: latest.date,
      kind,
      confirmed: false
    });
  }
  for (const o of ops2) {
    if (!validOp(o) || !o.repeat || monthOf(o) > asOfMonth) continue;
    signals.push({
      key: memoKey(o),
      name: o.name,
      type: o.type,
      cat: category(o),
      accountId: account(o),
      amount: o.amount,
      months: 0,
      lastDate: o.date,
      kind: recurrenceKind(o),
      confirmed: true
    });
  }
  return signals.sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || b.amount - a.amount);
}
function budgetStatus(ops2, budgets, month2, accountId = "") {
  const spent = monthlyTotals(ops2, month2, accountId).categories;
  const entries = Array.isArray(budgets) ? budgets.filter((b) => b && (!b.month || b.month === month2)).map((b) => [b.cat ?? b.category, b.amount ?? b.limit]) : Object.entries(budgets ?? {});
  return entries.filter(([cat, limit]) => typeof cat === "string" && cat && Number.isSafeInteger(limit) && limit > 0).map(([cat, amount]) => {
    const current = spent[cat] || 0, ratio = current / amount;
    return {
      cat,
      amount,
      spent: current,
      left: amount - current,
      ratio,
      status: ratio > 1 ? "over" : ratio >= 0.8 ? "near" : "ok"
    };
  });
}
function forecast(ops2, {
  asOfMonth,
  startingBalance = 0,
  months = 12,
  monthlyExtra = 0,
  oneOff = 0,
  accountId = ""
} = {}) {
  if (!validMonth(asOfMonth) || !Number.isSafeInteger(months) || months < 1 || months > 120 || ![startingBalance, monthlyExtra, oneOff].every(Number.isSafeInteger)) throw new RangeError("Param\xE8tres de pr\xE9vision invalides.");
  const transfers = confirmedOps(ops2);
  const allInScope = ops2.filter((o) => validOp(o) && (!accountId || account(o) === String(accountId)));
  const scope = allInScope.filter((o) => !transfers.has(o));
  const assumptions = [
    "Solde de d\xE9part saisi \xE0 la fin du mois de r\xE9f\xE9rence.",
    "Revenus limit\xE9s aux r\xE9currences reconnues ou saisies et aux op\xE9rations futures d\xE9j\xE0 pr\xE9vues.",
    "D\xE9penses hors r\xE9currences : m\xE9diane des mois pr\xE9c\xE9dents renseign\xE9s (six au plus, trois conseill\xE9s).",
    "Les salaires, abonnements et charges d\xE9tect\xE9s restent des estimations. Aucun solde bancaire n\u2019est r\xE9cup\xE9r\xE9."
  ];
  const recurring = detectRecurring(scope, asOfMonth).filter((o) => !o.confirmed);
  const manuals = scope.filter((o) => o.repeat);
  const recurringKeys = /* @__PURE__ */ new Set([...recurring.map((o) => o.key), ...manuals.map(memoKey)]);
  const history = /* @__PURE__ */ new Map();
  const cutoff = shiftMonth(asOfMonth, -6);
  for (const o of scope) {
    const month2 = monthOf(o);
    if (o.repeat || month2 < cutoff || month2 >= asOfMonth) continue;
    if (!history.has(month2)) history.set(month2, 0);
    if (o.type === "out" && !recurringKeys.has(memoKey(o))) history.set(month2, history.get(month2) + o.amount);
  }
  const variable = median([...history.values()]);
  const rows = [];
  let balance = startingBalance;
  for (let i = 1; i <= months; i++) {
    const month2 = shiftMonth(asOfMonth, i);
    const known = allInScope.filter((o) => !o.repeat && monthOf(o) === month2 && (accountId || !transfers.has(o)));
    const knownKeys = new Set(known.map(memoKey));
    const activeManuals = manuals.filter((o) => monthOf(o) <= month2 && !knownKeys.has(memoKey(o)));
    const activeManualKeys = new Set(activeManuals.map(memoKey));
    const projected = [
      ...known,
      ...activeManuals,
      ...recurring.filter((o) => !knownKeys.has(o.key) && !activeManualKeys.has(o.key))
    ];
    const knownVariable = known.reduce((sum, o) => o.type === "out" && !transfers.has(o) && !recurringKeys.has(memoKey(o)) ? sum + o.amount : sum, 0);
    let income = 0, expense = Math.max(0, variable - knownVariable);
    for (const o of projected) o.type === "in" ? income += o.amount : expense += o.amount;
    const adjustment = monthlyExtra + (i === 1 ? oneOff : 0);
    if (adjustment > 0) expense += adjustment;
    else income -= adjustment;
    const net = income - expense;
    balance += net;
    if (![income, expense, balance, net].every(Number.isSafeInteger)) throw new RangeError("Montants de pr\xE9vision trop \xE9lev\xE9s.");
    rows.push({ month: month2, income, expense, net, balance });
  }
  return { rows, historyMonths: history.size, assumptions, variableExpense: variable };
}
function loanScenario({ principal, annualRate, months, extra = 0 } = {}) {
  if (!Number.isSafeInteger(principal) || principal <= 0 || principal > 1e11 || !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100 || !Number.isSafeInteger(months) || months < 1 || months > 600 || !Number.isSafeInteger(extra) || extra < 0 || extra > 1e11) {
    throw new RangeError("Param\xE8tres de cr\xE9dit invalides.");
  }
  const rate = annualRate / 1200;
  const exact = rate ? principal * rate / -Math.expm1(-months * Math.log1p(rate)) : principal / months;
  const payment = Math.max(1, Math.round(exact));
  function run(regularPayment) {
    let residual = principal, interest = 0, total = 0, elapsed = 0, lastPayment = 0;
    while (residual > 0 && elapsed < months) {
      elapsed++;
      const accrued = Math.round(residual * rate);
      const paid = elapsed === months ? residual + accrued : Math.min(residual + accrued, regularPayment);
      residual += accrued - paid;
      interest += accrued;
      total += paid;
      lastPayment = paid;
    }
    return { payment: regularPayment, interest, total, months: elapsed, lastPayment };
  }
  const base = run(payment), accelerated = run(payment + extra);
  return { ...base, accelerated, savings: base.interest - accelerated.interest, monthsSaved: base.months - accelerated.months };
}

// ../../../tmp/budget-fix/original/src/app.mjs
var $ = (id) => document.getElementById(id);
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
var money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
var eur = (n) => Number.isFinite(n) ? money.format(n / 100) : "\u2014";
var localDate = () => {
  const d = /* @__PURE__ */ new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
var fmtDate = (d) => d?.split("-").reverse().join("/") || "";
var fmtMonth = (d) => new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" }).format(/* @__PURE__ */ new Date(d + "-01T12:00Z"));
var uid = () => globalThis.crypto?.randomUUID?.() || "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2);
var status = (t) => {
  $("notice").textContent = t;
};
var initial = loadDatabase();
var storageMessage = (err) => err?.name === "QuotaExceededError" ? "Le stockage de ce navigateur est plein. Aucun changement appliqu\xE9. T\xE9l\xE9charge un JSON de sauvegarde avant de lib\xE9rer de l\u2019espace." : err?.message || "Une erreur s\u2019est produite.";
var db = initial.db;
var tab = "home";
var editing = null;
var opPage = 0;
var opSearch = "";
var pending = null;
var importFile = null;
var importPage = 0;
var importGeneration = 0;
var backupPending = null;
var plan = null;
var scenario = null;
var transferCache = null;
var pageSize = 50;
var month = () => $("month").value || localDate().slice(0, 7);
var active = () => $("account-filter").value;
var account2 = (id) => db.accounts.find((a) => a.id === id);
var accountOptions = (id, all = false) => (all ? '<option value="">Tous les comptes</option>' : "") + db.accounts.map((a) => opt(a.id, a.name, id)).join("");
var opt = (v, l, cur) => '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? " selected" : "") + ">" + esc(l) + "</option>";
var cats = (t, c) => [.../* @__PURE__ */ new Set([...CATEGORIES[t] || [], ...c ? [c] : []])].map((x) => opt(x, x, c)).join("");
var button = (action, label, arg = "", kind = "alt") => '<button type="button" class="' + kind + '" data-action="' + action + '" data-id="' + esc(arg) + '">' + esc(label) + "</button>";
var input = (label, name, val = "", options = "") => "<label>" + label + '<input name="' + name + '" value="' + esc(val) + '" ' + options + "></label>";
var card = (title, body) => '<section class="card"><h2>' + title + "</h2>" + body + "</section>";
var form = (name, body, label = "Enregistrer") => '<form data-form="' + name + '"><div class="formgrid">' + body + '</div><div class="actions"><button type="submit">' + label + "</button></div></form>";
var sign = (n) => n < 0 ? "negative" : "positive";
var amountInput = (label, name, n = null, extra = "") => input(label, name, n == null ? "" : n / 100, 'type="number" step="0.01" ' + extra);
var metric = (label, n) => '<div><div class="muted">' + label + '</div><p class="metric">' + eur(n) + "</p></div>";
var line = (name, desc, buttons = "") => '<div class="item"><div class="row"><div><strong>' + esc(name) + '</strong><p class="muted">' + esc(desc) + '</p></div><div class="actions">' + buttons + "</div></div></div>";
var select = (label, name, opts, extra = "") => "<label>" + label + '<select name="' + name + '" ' + extra + ">" + opts + "</select></label>";
var number = (x, { negative = false, optional = false } = {}) => {
  if (x === "" && optional) return null;
  const n = parseMoney(x);
  if (!Number.isSafeInteger(n) || !negative && n < 0) throw Error("Montant invalide.");
  return n;
};
var required = (x) => {
  x = String(x ?? "").trim();
  if (!x) throw Error("Renseigne un nom.");
  return x;
};
function commit(fn, message) {
  const next = JSON.parse(JSON.stringify(db));
  fn(next);
  saveDatabase(next);
  db = next;
  transferCache = null;
  plan = null;
  editing = null;
  render();
  status(message);
}
function upsert(list, id, val) {
  const i = list.findIndex((v) => v.id === id);
  if (i < 0) list.push({ ...val, id: uid() });
  else list[i] = { ...list[i], ...val, id };
}
function transferRemove(next, id) {
  if (id) next.ops.forEach((o) => {
    if (o.transferId === id) delete o.transferId;
  });
}
function ask(t) {
  return window.confirm(t);
}
$("month").value = localDate().slice(0, 7);
if (initial.warning) {
  $("warning").hidden = false;
  $("warning").textContent = initial.warning;
}
if (initial.source === "legacy") status("Donn\xE9es V2.2 reprises. La sauvegarde d\u2019origine reste intacte.");
function render() {
  const m = month();
  if (!/^\d{4}-\d{2}$/.test(m)) return;
  $("account-filter").innerHTML = accountOptions(active(), true);
  document.querySelectorAll("[data-tab]").forEach((b) => b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  $("view").innerHTML = { home, ops, planView, wealth, data }[tab === "plan" ? "planView" : tab]();
}
function home() {
  const t = monthlyTotals(db.ops, month(), active()), b = budgetStatus(db.ops, db.budgets, month(), active());
  const balances = (active() ? [account2(active())] : db.accounts).filter((a) => a?.balance != null);
  let bal = balances.reduce((n, a) => n + a.balance, 0);
  const warnings = b.filter((x) => x.status !== "ok").map((x) => line(x.cat, x.status === "over" ? "D\xE9pass\xE9 de " + eur(-x.left) : "Encore " + eur(x.left) + " disponible")).join("");
  const rows = Object.entries(t.categories).sort((a, b2) => b2[1] - a[1]).map(([k, v]) => line(k, eur(v))).join("");
  return '<section class="card hero"><h2>' + esc(fmtMonth(month())) + '</h2><div class="metrics">' + metric("Revenus", t.income) + metric("D\xE9penses", t.expense) + metric("Bilan du mois", t.net) + metric("Soldes saisis", balances.length ? bal : null) + '</div><p class="muted">' + t.count + ' op\xE9rations \xB7 Les soldes saisis ne sont pas un solde bancaire en direct.</p></section><div class="grid">' + card("Alertes budg\xE9taires", warnings || '<p class="muted">' + (b.length ? "Aucun seuil atteint ce mois-ci." : "Cr\xE9e tes enveloppes dans Pr\xE9visions.") + "</p>") + card("D\xE9penses par cat\xE9gorie", rows || '<p class="muted">Pas de d\xE9penses pour ce mois.</p>') + "</div>";
}
function ops() {
  const edit = editing?.kind === "op" ? db.ops.find((o) => o.id === editing.id) : null;
  const type = edit?.type || "out";
  const filter = (o) => (!active() || active() === o.accountId) && (o.date.startsWith(month()) || o.repeat && o.date.slice(0, 7) <= month()) && (!opSearch || [o.name, o.cat, account2(o.accountId)?.name].join(" ").toLocaleLowerCase("fr").includes(opSearch.toLocaleLowerCase("fr")));
  const ops2 = db.ops.filter(filter).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, "fr"));
  const pages = Math.max(1, Math.ceil(ops2.length / pageSize));
  opPage = Math.min(opPage, pages - 1);
  const byId = new Map(db.ops.map((o) => [o.id, o]));
  const records = ops2.slice(opPage * pageSize, (opPage + 1) * pageSize).map((o) => line(o.name, [fmtDate(o.date), eur(o.type === "in" ? o.amount : -o.amount), account2(o.accountId)?.name, o.transferId ? "Virement confirm\xE9" : o.cat, o.repeat ? "Mensuel" : ""].filter(Boolean).join(" \xB7 "), button("edit-op", "Modifier", o.id) + (o.transferId ? button("unpair", "Dissocier", o.id) : "") + button("delete-op", "Supprimer", o.id, "danger"))).join("");
  transferCache ??= suggestTransfers(db.ops.filter((o) => !o.transferDismissed));
  const suggestions = transferCache.filter((p) => {
    const x = byId.get(p.outId), y = byId.get(p.inId);
    return x && y && (x.date.startsWith(month()) || y.date.startsWith(month())) && (!active() || [x.accountId, y.accountId].includes(active()));
  }).slice(0, 60);
  return card(edit ? "Modifier l\u2019op\xE9ration" : "Ajouter une op\xE9ration", form(
    "op",
    input("Libell\xE9", "name", edit?.name, 'required maxlength="200"') + select("Sens", "type", opt("out", "D\xE9pense", type) + opt("in", "Revenu", type)) + amountInput("Montant (\u20AC)", "amount", edit?.amount, 'required min="0.01"') + input("Date", "date", edit?.date || localDate(), 'type="date" required') + select("Compte", "accountId", accountOptions(edit?.accountId || active())) + select("Cat\xE9gorie", "cat", cats(type, edit?.cat || "Autres")) + '<label><input name="repeat" type="checkbox" ' + (edit?.repeat ? "checked" : "") + "> Tous les mois</label>"
  ) + (edit ? button("cancel-edit", "Annuler") : "")) + card("Op\xE9rations du mois", form("search", input("Rechercher par libell\xE9, compte ou cat\xE9gorie", "q", opSearch), "Rechercher") + '<p class="muted">' + ops2.length + " op\xE9rations</p>" + (records || "<p>Aucun r\xE9sultat.</p>") + pager("op-page", opPage, pages)) + card("Virements internes possibles", '<p class="muted">V\xE9rifie que les deux op\xE9rations correspondent. Rien n\u2019est exclu du budget sans validation.</p>' + suggestions.map((p) => {
    const x = byId.get(p.outId), y = byId.get(p.inId);
    return line(eur(p.amount) + " \xB7 " + fmtDate(x.date) + " \u2192 " + fmtDate(y.date), (account2(x.accountId)?.name || "") + " \u2192 " + (account2(y.accountId)?.name || "") + " \xB7 " + x.name + " / " + y.name, button("pair", "Confirmer le virement", p.outId) + button("dismiss-pair", "Pas un virement", p.outId));
  }).join("") + (suggestions.length ? "" : "<p>Aucune paire sugg\xE9r\xE9e pour ce mois.</p>"));
}
function pager(key, p, pages) {
  return pages > 1 ? '<div class="actions">' + (p ? button(key, "Pr\xE9c\xE9dent", p - 1) : "") + "<span>Page " + (p + 1) + " / " + pages + "</span>" + (p + 1 < pages ? button(key, "Suivant", p + 1) : "") + "</div>" : "";
}
function planView() {
  const b = budgetStatus(db.ops, db.budgets, month(), active()), recurrent = detectRecurring(db.ops, month()).filter((r) => !active() || r.accountId === active()).slice(0, 50);
  const values = plan?.values || { startingBalance: (active() ? [account2(active())] : db.accounts).filter((a) => a?.balance != null).reduce((s, a) => s + a.balance, 0), monthlyExtra: 0, oneOff: 0 };
  const f = plan?.result || forecast(db.ops, { ...values, asOfMonth: month(), accountId: active() });
  const sim = scenario?.result;
  const table = '<div class="tablewrap"><table><thead><tr><th>Mois</th><th>Entr\xE9es</th><th>Sorties</th><th>Variation</th><th>Solde</th></tr></thead><tbody>' + f.rows.map((r) => '<tr><th scope="row">' + esc(fmtMonth(r.month)) + "</th><td>" + eur(r.income) + "</td><td>" + eur(r.expense) + '</td><td class="' + sign(r.net) + '">' + eur(r.net) + '</td><td class="' + sign(r.balance) + '">' + eur(r.balance) + "</td></tr>").join("") + "</tbody></table></div>";
  return card("Projection sur 12 mois", '<p class="muted">Projection indicative \xE0 partir du mois suivant. V\xE9rifie le solde de d\xE9part au dernier jour du mois affich\xE9 : les soldes saisis peuvent avoir une autre date. Une d\xE9pense simul\xE9e ne modifie pas tes comptes.</p>' + form("forecast", amountInput("Solde de d\xE9part (\u20AC)", "startingBalance", values.startingBalance, "required") + amountInput("D\xE9pense mensuelle en plus (\u20AC)", "monthlyExtra", values.monthlyExtra, 'min="0" required') + amountInput("Achat ponctuel le mois prochain (\u20AC)", "oneOff", values.oneOff, 'min="0" required'), "Simuler") + '<p class="muted">' + esc(f.historyMonths) + " mois d\u2019historique pris en compte. " + esc(Array.isArray(f.assumptions) ? f.assumptions.join(" \xB7 ") : "") + "</p>" + (!f.historyMonths ? '<p class="muted">Historique insuffisant pour estimer les d\xE9penses courantes. Base-toi sur les hypoth\xE8ses, pas sur le solde affich\xE9 seul.</p>' : "") + (f.rows.some((r) => r.balance < 0) ? '<p class="negative"><strong>Solde n\xE9gatif projet\xE9 :</strong> ' + esc(fmtMonth(f.rows.find((r) => r.balance < 0).month)) + "</p>" : "") + table) + '<div class="grid">' + card("Enveloppes mensuelles", form("budget", select("Cat\xE9gorie", "cat", cats("out", "Alimentation")) + amountInput("Plafond (\u20AC)", "amount", null, 'required min="0.01"')) + b.map((x) => '<div class="item"><div class="row"><strong class="' + (x.status === "over" ? "negative" : "") + '">' + esc(x.cat) + "</strong>" + button("delete-budget", "Retirer", x.cat, "danger") + "</div><p>" + eur(x.spent) + " / " + eur(x.amount) + '</p><progress max="100" value="' + Math.max(0, Math.min(100, (Number(x.ratio) || 0) * 100)) + '" aria-label="' + esc(x.cat) + '"></progress></div>').join("")) + card("Revenus et charges rep\xE9r\xE9s", '<p class="muted">Suggestions tir\xE9es de tes op\xE9rations. Rien n\u2019est ajout\xE9 aux op\xE9rations.</p>' + recurrent.map((x) => line(x.name, [{ salary: "Salaire", subscription: "Abonnement", charge: "Charge", income: "Revenu" }[x.kind], eur(x.amount), x.confirmed ? "R\xE9currence saisie" : x.months + " mois"].join(" \xB7 "))).join("") + (!recurrent.length ? "<p>Pas encore de r\xE9currence dans l\u2019historique.</p>" : "")) + "</div>" + card("Simulateur de remboursement", form(
    "loan-sim",
    amountInput("Capital restant (\u20AC)", "principal", scenario?.values.principal, 'required min="0.01"') + input("Taux annuel nominal (%)", "annualRate", scenario?.values.annualRate, 'type="number" min="0" max="100" step="0.01" required') + input("Dur\xE9e restante (mois)", "months", scenario?.values.months, 'type="number" min="1" max="600" required') + amountInput("Suppl\xE9ment par mois (\u20AC)", "extra", scenario?.values.extra ?? 0, 'min="0" required'),
    "Simuler"
  ) + (sim ? '<div class="metrics">' + metric("Mensualit\xE9 estim\xE9e", sim.payment) + metric("Int\xE9r\xEAts estim\xE9s", sim.interest) + metric("\xC9conomie d\u2019int\xE9r\xEAts", sim.savings) + "</div><p>Dur\xE9e avec suppl\xE9ment : " + esc(sim.accelerated.months) + " mois.</p>" : "") + "<small>Estimation \xE0 taux fixe, hors assurance, frais et indemnit\xE9s.</small>");
}
function wealth() {
  const edit = (key, kind) => editing?.kind === kind ? db[key].find((x) => x.id === editing.id) : null;
  const a = edit("accounts", "account"), g = edit("goals", "goal"), l = edit("loans", "loan"), i = edit("investments", "investment");
  const cancel = (x) => x ? button("cancel-edit", "Annuler") : "";
  return '<div class="grid">' + card(a ? "Modifier le compte" : "Comptes", form("account", input("Nom", "name", a?.name, 'required maxlength="100"') + select("Type", "kind", [.../* @__PURE__ */ new Set(["Courant", "\xC9pargne", "Esp\xE8ces", "Investissement", "Autre", ...a?.kind ? [a.kind] : []])].map((k) => opt(k, k, a?.kind)).join("")) + amountInput("Solde relev\xE9 (\u20AC)", "balance", a?.balance) + input("Date du solde", "date", a?.date || "", 'type="date"')) + cancel(a) + db.accounts.map((x) => line(x.name, [x.kind, x.balance == null ? "Solde non renseign\xE9" : eur(x.balance), fmtDate(x.date)].filter(Boolean).join(" \xB7 "), button("edit-account", "Modifier", x.id) + button("delete-account", "Retirer", x.id, "danger"))).join("")) + card(g ? "Modifier l\u2019objectif" : "Objectifs d\u2019\xE9pargne", form("goal", input("Objectif", "name", g?.name, 'required maxlength="100"') + amountInput("Cible (\u20AC)", "target", g?.target, 'required min="0.01"') + amountInput("D\xE9j\xE0 \xE9pargn\xE9 (\u20AC)", "saved", g?.saved ?? 0, 'required min="0"')) + cancel(g) + db.goals.map((x) => line(x.name, eur(x.saved) + " / " + eur(x.target), button("edit-goal", "Modifier", x.id) + button("delete-goal", "Retirer", x.id, "danger")) + '<progress aria-label="' + esc(x.name) + '" max="' + Math.max(x.target, 1) + '" value="' + Math.min(x.saved, x.target) + '"></progress>').join("")) + card(l ? "Modifier le cr\xE9dit" : "Cr\xE9dits", form("loan", input("Nom", "name", l?.name, 'required maxlength="100"') + amountInput("Capital restant (\u20AC)", "remaining", l?.remaining, 'required min="0"') + amountInput("Mensualit\xE9 (\u20AC)", "monthly", l?.monthly, 'required min="0"') + input("Jour de pr\xE9l\xE8vement", "day", l?.day ?? 1, 'type="number" min="1" max="31" required') + input("Taux nominal (%)", "rate", l?.rate, 'type="number" min="0" max="100" step="0.01"')) + cancel(l) + db.loans.map((x) => line(x.name, eur(x.remaining) + " restant \xB7 " + eur(x.monthly) + "/mois \xB7 le " + x.day, button("edit-loan", "Modifier", x.id) + button("delete-loan", "Retirer", x.id, "danger"))).join("") + "<small>Registre manuel. Une mensualit\xE9 d\xE9j\xE0 import\xE9e ne doit pas \xEAtre ajout\xE9e une seconde fois.</small>") + card(i ? "Modifier le placement" : "Investissements", form("investment", input("Nom", "name", i?.name, 'required maxlength="100"') + amountInput("Co\xFBt d\u2019acquisition (\u20AC)", "cost", i?.cost, 'required min="0"') + amountInput("Valeur relev\xE9e (\u20AC)", "value", i?.value, 'required min="0"') + input("Date de valorisation", "date", i?.date || localDate(), 'type="date" required')) + cancel(i) + db.investments.map((x) => line(x.name, eur(x.value) + " \xB7 \xE9cart " + eur(x.value - x.cost) + " \xB7 " + fmtDate(x.date), button("edit-investment", "Modifier", x.id) + button("delete-investment", "Retirer", x.id, "danger"))).join("") + "<small>Valorisation manuelle, sans cours en direct ni ordre de bourse.</small>") + "</div>";
}
function importTotals() {
  if (!pending) return "";
  const rows = [...pending.rows.filter((o) => !o._skip), ...(pending.duplicates || []).filter((o) => o._include)];
  let incoming = 0, outgoing = 0;
  for (const o of rows) if (o.type === "in") incoming += o.amount;
  else outgoing += o.amount;
  return "S\xE9lection : " + rows.length + " \xB7 Cr\xE9dits " + eur(incoming) + " \xB7 D\xE9bits " + eur(outgoing) + " \xB7 Net " + eur(incoming - outgoing);
}
function data() {
  const ac = importFile?.accountId || active();
  let importView = select("Compte de destination", "import-account", accountOptions(ac), 'id="import-account"') + '<p><label>Fichier bancaire CSV<input id="import-file" type="file" accept=".csv,.txt,text/csv,text/plain"></label></p><p class="muted">Un fichier peut couvrir plusieurs mois ou ann\xE9es. Choisis le compte avant l\u2019analyse. Les \xE9critures seront rang\xE9es par date.</p>';
  if (pending) {
    const maps = pending.mapping || {};
    const manual = ["date", "name", "amount", "debit", "credit"].map((k, i) => select(["Date", "Libell\xE9", "Montant sign\xE9", "D\xE9bit", "Cr\xE9dit"][i], k, opt(-1, "Non utilis\xE9", maps[k] ?? -1) + (pending.columns || []).map((x, j) => opt(j, x || "Colonne " + (j + 1), maps[k])).join(""))).join("");
    if (pending.columns?.length) importView += "<details " + (pending.needsMapping ? "open" : "") + "><summary>V\xE9rifier ou corriger les colonnes d\xE9tect\xE9es</summary>" + form("mapping", select("Ligne des titres", "header", (pending.headerChoices || []).map((cells, j) => opt(j + 1, j + 1 + " \xB7 " + cells.join(" / ").slice(0, 120), Number(pending.headerIndex ?? 0) + 1)).join("")) + manual, "R\xE9analyser") + "</details>";
    const months = pending.months || [];
    importView += "<p><strong>" + pending.rows.length + " lignes nouvelles</strong> \xB7 " + pending.skipped + " doublons probables \xB7 " + pending.invalid + " lignes ignor\xE9es</p>";
    if (!pending.needsMapping) importView += '<p id="import-totals" class="muted" aria-live="polite">' + esc(importTotals()) + "</p>";
    if (months.length) importView += '<p class="muted">' + esc(fmtMonth(months[0])) + " \xE0 " + esc(fmtMonth(months.at(-1))) + " \xB7 " + months.length + " mois</p>";
    if (pending.needsMapping) importView += '<p class="negative">V\xE9rifie la ligne des titres et le format du montant avant de continuer.</p>';
    if (pending.invalidRows?.length) importView += "<details><summary>Voir les lignes ignor\xE9es</summary><ul>" + pending.invalidRows.slice(0, 20).map((x) => "<li>Ligne " + esc(x.line) + " : " + esc(x.reason) + "</li>").join("") + "</ul></details>";
    if (pending.duplicates?.length) importView += '<details><summary>V\xE9rifier les doublons probables</summary><p class="muted">Ils sont \xE9cart\xE9s. R\xE9int\xE8gre uniquement les \xE9critures r\xE9ellement distinctes.</p>' + pending.duplicates.slice(0, 30).map((o, j) => '<div class="item"><label><input type="checkbox" data-duplicate="' + j + '" ' + (o._include ? "checked" : "") + "> " + esc(fmtDate(o.date) + " \xB7 " + o.name + " \xB7 " + eur(o.amount)) + "</label></div>").join("") + (pending.duplicates.length > 30 ? "<small>30 premi\xE8res lignes affich\xE9es.</small>" : "") + "</details>";
    const pages = Math.max(1, Math.ceil(pending.rows.length / pageSize));
    importPage = Math.min(importPage, pages - 1);
    importView += '<div class="preview-list">' + pending.rows.slice(importPage * pageSize, (importPage + 1) * pageSize).map((o, j) => {
      const ix = importPage * pageSize + j;
      return '<div class="item"><label><input type="checkbox" data-import-row="' + ix + '" ' + (o._skip ? "" : "checked") + "> " + esc(fmtDate(o.date) + " \xB7 " + o.name + " \xB7 " + eur(o.type === "in" ? o.amount : -o.amount)) + '</label><label>Cat\xE9gorie<select data-import-cat="' + ix + '">' + cats(o.type, o.cat) + "</select></label></div>";
    }).join("") + "</div>" + pager("import-page", importPage, pages) + '<div class="actions">' + ((pending.rows.length || pending.duplicates?.length) && !pending.needsMapping ? button("commit-import", "Confirmer l\u2019import", "", "") : "") + button("cancel-import", "Annuler") + "</div>";
  }
  const counts = backupPending?.counts;
  return card("Importer un CSV Cr\xE9dit Agricole", importView) + card("Sauvegarde JSON", '<p>Fais une copie avant une mise \xE0 jour ou avant de changer d\u2019appareil. Ne d\xE9pose ni l\u2019export bancaire ni la sauvegarde sur GitHub.</p><div class="actions">' + button("download", "T\xE9l\xE9charger le JSON", "", "") + button("show-backup", "Afficher pour copier") + button("download-csv", "Exporter les op\xE9rations (CSV)") + button("rollback", "Restaurer la copie pr\xE9c\xE9dente") + '</div><textarea id="export-text" hidden readonly rows="6" aria-label="Sauvegarde \xE0 copier"></textarea>') + card("Restaurer une sauvegarde V2.2 ou Ultimate", '<p class="muted">La v\xE9rification ne remplace rien. Le remplacement n\xE9cessite une confirmation distincte.</p><label>Ouvrir un fichier JSON<input id="restore-file" type="file" accept=".json,application/json"></label><label>Ou coller le JSON<textarea id="restore-text" rows="4" spellcheck="false"></textarea></label><div class="actions">' + button("check-backup", "V\xE9rifier la sauvegarde", "", "") + "</div>" + (counts ? "<p>Sauvegarde v\xE9rifi\xE9e : " + counts.ops + " op\xE9rations, " + counts.accounts + " comptes, " + counts.goals + " objectifs, " + counts.loans + " cr\xE9dits, " + counts.investments + " placements.</p>" + button("confirm-backup", "Remplacer les donn\xE9es actuelles", "", "danger") + " " + button("cancel-backup", "Annuler") : ""));
}
function analyze(mapping) {
  if (!importFile) throw Error("Choisis un fichier CSV.");
  const a = account2(importFile.accountId);
  if (!a) throw Error("Choisis le compte de destination.");
  pending = parseImport(importFile.buffer, { accountId: a.id, owner: a.name, rules: db.rules, existing: db.ops, mapping });
  importPage = 0;
  render();
}
function saveImport() {
  if (!pending || pending.needsMapping) return;
  const chosen = [...pending.rows.filter((o) => !o._skip), ...(pending.duplicates || []).filter((o) => o._include)];
  if (!chosen.length) throw Error("Aucune op\xE9ration s\xE9lectionn\xE9e.");
  const last = chosen.map((o) => o.date).sort().at(-1).slice(0, 7);
  commit((next) => {
    for (const row of chosen) {
      const { ...o } = row;
      delete o._include;
      delete o._skip;
      delete o._learn;
      o.id = uid();
      if (row._learn) learnCategory(next.rules, o);
      next.ops.push(o);
    }
  }, chosen.length + " op\xE9rations import\xE9es.");
  pending = null;
  importFile = null;
  tab = "ops";
  opPage = 0;
  opSearch = "";
  $("month").value = last;
  render();
}
function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3e3);
}
function downloadCsv() {
  const cell = (v) => '"' + String(v ?? "").replace(/^[\t\r\n ]*[=+@-]/, "'$&").replace(/"/g, '""') + '"';
  const rows = [["Date", "Libell\xE9", "D\xE9bit EUR", "Cr\xE9dit EUR", "Cat\xE9gorie", "Compte", "Mensuel", "Virement confirm\xE9"]];
  for (const o of db.ops) {
    const amount = (o.amount / 100).toFixed(2).replace(".", ",");
    rows.push([o.date, o.name, o.type === "out" ? amount : "", o.type === "in" ? amount : "", o.cat, account2(o.accountId)?.name || o.owner, o.repeat ? "Oui" : "Non", o.transferId ? "Oui" : "Non"]);
  }
  downloadBlob(new Blob(["\uFEFF", rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), "Mon-Budget-operations-" + localDate() + ".csv");
}
function saveBackup(forceText) {
  const blob = new Blob([exportBackup(db)], { type: "application/json" });
  if (forceText) {
    $("export-text").hidden = false;
    $("export-text").value = exportBackup(db);
    $("export-text").focus();
    $("export-text").select();
    return;
  }
  downloadBlob(blob, "Mon-Budget-" + localDate() + ".json");
}
function afterRestore(next, message) {
  db = next;
  backupPending = null;
  importFile = null;
  pending = null;
  transferCache = null;
  plan = null;
  editing = null;
  $("warning").hidden = true;
  render();
  status(message);
}
var kinds = { account: "accounts", goal: "goals", loan: "loans", investment: "investments", op: "ops" };
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    editing = null;
    render();
    status("");
    return;
  }
  if (!b.dataset.action) return;
  const { action: a, id } = b.dataset;
  try {
    if (a.startsWith("edit-")) {
      editing = { kind: a.slice(5), id };
      render();
      $("view").querySelector("form input")?.focus();
      return;
    }
    if (a.startsWith("delete-") && a !== "delete-budget") {
      const k = a.slice(7), list = kinds[k];
      if (!list) return;
      if (k === "account" && (db.accounts.length <= 1 || db.ops.some((o) => o.accountId === id) || importFile?.accountId === id)) throw Error("Garde au moins un compte et r\xE9affecte les op\xE9rations avant de retirer ce compte.");
      if (!ask("Confirmer la suppression ?")) return;
      commit((n) => {
        if (k === "op") transferRemove(n, n.ops.find((x) => x.id === id)?.transferId);
        n[list] = n[list].filter((x) => x.id !== id);
      }, "\xC9l\xE9ment supprim\xE9.");
      return;
    }
    switch (a) {
      case "cancel-edit":
        editing = null;
        render();
        break;
      case "op-page":
        opPage = +id;
        render();
        break;
      case "import-page":
        importPage = +id;
        render();
        break;
      case "cancel-import":
        importGeneration++;
        pending = null;
        importFile = null;
        render();
        status("Import annul\xE9.");
        break;
      case "commit-import":
        saveImport();
        break;
      case "download":
        saveBackup(false);
        break;
      case "download-csv":
        downloadCsv();
        break;
      case "show-backup":
        saveBackup(true);
        break;
      case "check-backup": {
        backupPending = null;
        const text = $("restore-text").value;
        try {
          backupPending = previewBackup(text);
          render();
          status("Sauvegarde valide. Aucune donn\xE9e remplac\xE9e.");
        } catch (err) {
          render();
          $("restore-text").value = text;
          throw err;
        }
        break;
      }
      case "cancel-backup":
        backupPending = null;
        render();
        break;
      case "confirm-backup":
        if (backupPending && ask("Remplacer les donn\xE9es actuelles ? Une copie de la version actuelle sera conserv\xE9e si elle est lisible.")) afterRestore(restoreBackup(backupPending), "Sauvegarde restaur\xE9e.");
        break;
      case "rollback":
        if (ask("Restaurer la copie pr\xE9c\xE9dente ? Exporte d\u2019abord un JSON si tu souhaites garder tes derni\xE8res modifications.")) afterRestore(rollbackDatabase(), "Copie pr\xE9c\xE9dente restaur\xE9e.");
        break;
      case "delete-budget":
        commit((n) => delete n.budgets[id], "Enveloppe retir\xE9e.");
        break;
      case "dismiss-pair":
        commit((n) => {
          let o = n.ops.find((x) => x.id === id);
          if (o) o.transferDismissed = true;
        }, "Suggestion \xE9cart\xE9e.");
        break;
      case "unpair": {
        const o = db.ops.find((x) => x.id === id);
        if (o?.transferId && ask("Dissocier ces deux \xE9critures ?")) commit((n) => transferRemove(n, o.transferId), "\xC9critures dissoci\xE9es.");
        break;
      }
      case "pair": {
        const p = suggestTransfers(db.ops.filter((o) => !o.transferDismissed)).find((x) => x.outId === id);
        if (!p) throw Error("La suggestion n\u2019est plus disponible.");
        commit((n) => {
          const key = uid();
          for (const o of n.ops) if ([p.outId, p.inId].includes(o.id)) o.transferId = key;
        }, "Virement confirm\xE9. Les deux \xE9critures restent visibles.");
        break;
      }
    }
  } catch (err) {
    status(storageMessage(err));
  }
});
document.addEventListener("submit", (e) => {
  const name = e.target.dataset.form;
  if (!name) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const id = editing?.kind === name ? editing.id : null;
  try {
    switch (name) {
      case "op": {
        const val = { accountId: f.accountId, owner: account2(f.accountId)?.name, name: required(f.name), type: f.type, date: f.date, amount: number(f.amount), cat: f.cat, repeat: !!f.repeat };
        if (!val.owner || !val.amount) throw Error("S\xE9lectionne un compte et saisis un montant positif.");
        commit((n) => {
          const old = n.ops.find((o) => o.id === id);
          if (old?.transferId && ["amount", "accountId", "type", "date", "repeat", "cat"].some((k) => old[k] !== val[k])) transferRemove(n, old.transferId);
          upsert(n.ops, id, val);
          if (f.cat !== guessCategory(val.name, val.type, n.rules)) learnCategory(n.rules, val);
        }, "Op\xE9ration enregistr\xE9e.");
        $("month").value = val.date.slice(0, 7);
        if (active() && active() !== val.accountId) $("account-filter").value = val.accountId;
        render();
        break;
      }
      case "account": {
        const name2 = required(f.name);
        if (db.accounts.some((x) => x.id !== id && x.name.toLocaleLowerCase("fr") === name2.toLocaleLowerCase("fr"))) throw Error("Ce compte existe d\xE9j\xE0.");
        const balance = number(f.balance, { negative: true, optional: true });
        if (balance != null && !f.date) throw Error("Indique la date du solde relev\xE9.");
        commit((n) => {
          upsert(n.accounts, id, { name: name2, kind: f.kind, balance, date: f.date });
          if (id) n.ops.forEach((o) => {
            if (o.accountId === id) o.owner = name2;
          });
        }, "Compte enregistr\xE9.");
        break;
      }
      case "goal":
        commit((n) => upsert(n.goals, id, { name: required(f.name), target: number(f.target), saved: number(f.saved) }), "Objectif enregistr\xE9.");
        break;
      case "loan":
        commit((n) => upsert(n.loans, id, { name: required(f.name), remaining: number(f.remaining), monthly: number(f.monthly), day: +f.day, rate: f.rate === "" ? null : +f.rate }), "Cr\xE9dit enregistr\xE9.");
        break;
      case "investment":
        commit((n) => upsert(n.investments, id, { name: required(f.name), cost: number(f.cost), value: number(f.value), date: f.date }), "Placement enregistr\xE9.");
        break;
      case "budget":
        if (f.cat === "Virement interne") throw Error("Un virement interne n\u2019est pas une enveloppe de d\xE9penses.");
        commit((n) => {
          n.budgets[f.cat] = number(f.amount);
        }, "Enveloppe enregistr\xE9e.");
        break;
      case "search":
        opSearch = f.q.trim();
        opPage = 0;
        render();
        break;
      case "forecast": {
        const values = { startingBalance: number(f.startingBalance, { negative: true }), monthlyExtra: number(f.monthlyExtra), oneOff: number(f.oneOff) };
        plan = { values, result: forecast(db.ops, { ...values, asOfMonth: month(), accountId: active() }) };
        render();
        break;
      }
      case "loan-sim": {
        const values = { principal: number(f.principal), annualRate: +f.annualRate, months: +f.months, extra: number(f.extra) };
        scenario = { values, result: loanScenario(values) };
        render();
        break;
      }
      case "mapping":
        analyze({ delimiter: pending?.delimiter, headerIndex: +f.header - 1, date: +f.date, name: +f.name, amount: +f.amount, debit: +f.debit, credit: +f.credit });
        break;
    }
  } catch (err) {
    status(storageMessage(err));
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "restore-text" && backupPending) {
    backupPending = null;
    document.querySelector('[data-action="confirm-backup"]')?.remove();
  }
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  try {
    if (el.id === "month" || el.id === "account-filter") {
      opPage = 0;
      plan = null;
      editing = null;
      render();
      return;
    }
    if (el.name === "type" && el.form?.dataset.form === "op") {
      el.form.elements.cat.innerHTML = cats(el.value, el.value === "out" ? "Autres" : "Autres revenus");
      return;
    }
    if (el.name === "header" && el.form?.dataset.form === "mapping") {
      analyze({ delimiter: pending?.delimiter, headerIndex: +el.value - 1 });
      document.querySelector("details")?.setAttribute("open", "");
      return;
    }
    if (el.id === "import-file") {
      const file = el.files[0];
      if (!file) return;
      const accountId = $("import-account").value;
      if (file.size > 20 * 1024 * 1024) throw Error("Fichier trop volumineux (20 Mo maximum).");
      const gen = ++importGeneration;
      pending = null;
      const buffer = await file.arrayBuffer();
      if (gen !== importGeneration || tab !== "data") return;
      importFile = { buffer, accountId };
      analyze();
      status("V\xE9rifie les op\xE9rations avant de confirmer.");
      return;
    }
    if (el.id === "import-account" && importFile) {
      importFile.accountId = el.value;
      analyze();
      return;
    }
    if (el.id === "restore-file") {
      const file = el.files[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) throw Error("Sauvegarde trop volumineuse (20 Mo maximum).");
      backupPending = null;
      const text = await file.text();
      render();
      $("restore-text").value = text;
      status("Fichier charg\xE9. Clique sur V\xE9rifier la sauvegarde.");
      return;
    }
    if (el.dataset.importRow != null) pending.rows[+el.dataset.importRow]._skip = !el.checked;
    if (el.dataset.importCat != null) {
      const o = pending.rows[+el.dataset.importCat];
      o.cat = el.value;
      o._learn = true;
    }
    if (el.dataset.duplicate != null) pending.duplicates[+el.dataset.duplicate]._include = el.checked;
    if ((el.dataset.importRow != null || el.dataset.duplicate != null) && $("import-totals")) $("import-totals").textContent = importTotals();
  } catch (err) {
    status(storageMessage(err));
  }
});
render();
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {
});
