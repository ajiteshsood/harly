/**
 * Pure rules for duplicate detection. The only duplicate identifiers are a
 * matching normalized email address, or (when email does not match) a matching
 * phone number. Names and profile details are deliberately not identifiers.
 */

/** Latin letters with diacritics -> base letters; mirrored in SQL by `translate`. */
export const ACCENT_FROM = "áàäâãåéèëêíìïîóòöôõúùüûñçýÿ";
export const ACCENT_TO = "aaaaaaeeeeiiiiooooouuuuncyy";

/** Lowercase, strip combining accents, collapse whitespace. "José  Núñez" -> "jose nunez". */
export function foldName(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Escape LIKE/ILIKE wildcards so a name like "100%" or "O_Brien" is matched
 * literally (Postgres' default escape character is backslash).
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** `%value%` pattern with wildcards in `value` escaped. */
export function containsPattern(value: string): string {
  return `%${escapeLikePattern(value)}%`;
}

/** Digits only; null when too short to be a usable identifier. */
export function normalizePhone(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 7 ? digits : null;
}

/** Trailing 8 digits, used to find candidate rows cheaply; `phonesMatch` decides. */
export function phoneKey(value: string | null | undefined): string | null {
  const digits = normalizePhone(value);
  return digits ? digits.slice(-8) : null;
}

/**
 * Same number written differently: "+54 11 5555-1234" equals "(011) 5555 1234".
 * One side may omit the country code, so the shorter number (without trunk
 * zeros) may be the tail of the longer one, but only when it is long enough to
 * identify a subscriber.
 */
export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const first = normalizePhone(a);
  const second = normalizePhone(b);
  if (!first || !second) return false;
  if (first === second) return true;
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  const national = short.replace(/^0+/, "");
  return national.length >= 8 && long.endsWith(national);
}

const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/** Email identity: trim surrounding whitespace and compare case-insensitively. */
export function normalizeEmail(value: string | null | undefined): string | null {
  const normalized = (value ?? "").trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  return at > 0 && at < normalized.length - 1 ? normalized : null;
}

/** LinkedIn profile slug, lowercase and decoded: ".../in/Ana-Torres/?trk=x" -> "ana-torres". */
export function normalizeLinkedinUrl(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const match = raw.match(/linkedin\.com\/(?:in|pub)\/([^/?#\s]+)/i);
  if (!match) return null;
  let slug = match[1]!;
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // keep the raw slug
  }
  slug = foldName(slug).replace(/\s/g, "");
  return slug.length >= 2 ? slug : null;
}

/** GitHub user name, lowercase: "https://github.com/Ana-Torres/repo" -> "ana-torres". */
export function normalizeGithubUrl(value: string | null | undefined): string | null {
  const match = (value ?? "").trim().match(/github\.com\/([^/?#\s]+)/i);
  if (!match) return null;
  const user = match[1]!.toLowerCase();
  return user.length >= 2 ? user : null;
}

/**
 * Words of a name, folded and sorted, so "Carlos Rivera", "RIVERA, Carlos" and
 * "Rivera Carlos" give the same key. Null unless both first and last name are
 * present: a lone first or last name never identifies anyone.
 */
export function nameTokens(firstName: string | null | undefined, lastName: string | null | undefined): string[] | null {
  const split = (value: string | null | undefined) =>
    foldName(value)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const first = split(firstName);
  const last = split(lastName);
  if (first.length === 0 || last.length === 0) return null;
  return [...first, ...last].sort();
}

export function fullNameKey(firstName: string | null | undefined, lastName: string | null | undefined): string | null {
  return nameTokens(firstName, lastName)?.join(" ") ?? null;
}

/** The city part of a location: "Buenos Aires, Argentina" -> "buenos aires". */
function cityKey(value: string | null | undefined): string | null {
  const city = foldName((value ?? "").split(",")[0]);
  return city.length >= 2 ? city : null;
}

function sameLocation(a: string | null | undefined, b: string | null | undefined): boolean {
  const cityA = cityKey(a);
  return Boolean(cityA) && cityA === cityKey(b);
}

function sameHeadline(a: string | null | undefined, b: string | null | undefined): boolean {
  const headline = foldName(a);
  return headline.length >= 3 && headline === foldName(b);
}

/** Why two candidates look like the same person. */
export type DuplicateReason =
  | "email"
  | "phone"
  | "linkedin"
  | "github"
  | "name"
  | "location"
  | "headline";

export type DuplicateIdentity = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  headline?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
};

export type DuplicateAssessment = {
  /** high: a shared email, phone or profile. medium: the same full name. */
  confidence: "high" | "medium";
  reasons: DuplicateReason[];
};

/**
 * Duplicate identity is intentionally limited to email and phone. Email is
 * checked first; phone is the fallback. Names, location, headline and profile
 * links never create a duplicate match.
 */
export function assessDuplicate(a: DuplicateIdentity, b: DuplicateIdentity): DuplicateAssessment | null {
  const emailA = normalizeEmail(a.email);
  const emailB = normalizeEmail(b.email);
  if (emailA && emailB && emailA === emailB) {
    return { confidence: "high", reasons: ["email"] };
  }
  if (phonesMatch(a.phone, b.phone)) {
    return { confidence: "high", reasons: ["phone"] };
  }
  return null;
}

/** Ordered pair used to store and look up a dismissal. */
export function orderedPair(first: string, second: string): [string, string] {
  const [a, b] = [first.toLowerCase(), second.toLowerCase()];
  return a < b ? [a, b] : [b, a];
}

/** English summary of the reasons, e.g. "Same name and same location". */
export function describeReasons(reasons: DuplicateReason[]): string {
  const labels: Record<DuplicateReason, string> = {
    email: "same email",
    phone: "same phone number",
    linkedin: "same LinkedIn profile",
    github: "same GitHub profile",
    name: "same name",
    location: "same location",
    headline: "same headline",
  };
  const phrase = reasons.map((reason) => labels[reason]);
  const joined =
    phrase.length > 1 ? `${phrase.slice(0, -1).join(", ")} and ${phrase.at(-1)}` : (phrase[0] ?? "");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}
