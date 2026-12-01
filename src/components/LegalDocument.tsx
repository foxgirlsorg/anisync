import { getLocale, getTranslations } from "next-intl/server";
import { getLegalDoc, type LegalKind } from "@/content/legal";
import { isLocale, defaultLocale } from "@/i18n/config";

const DEFAULT_CONTACT_EMAIL = "contact@foxgirls.org";

/** Operator identity comes from the environment, so each self-hosted instance names its own operator. */
function operatorDetails(fallbackOperator: string) {
  const operator = process.env.LEGAL_OPERATOR_NAME?.trim() || fallbackOperator;
  const email = process.env.LEGAL_CONTACT_EMAIL?.trim() || DEFAULT_CONTACT_EMAIL;
  return { operator, contact: email };
}

function fill(text: string, values: { operator: string; contact: string }) {
  return text.replaceAll("{operator}", values.operator).replaceAll("{contact}", values.contact);
}

const LINK_RE = /(https?:\/\/[^\s)]+?(?=[.,;]?(?:\s|$))|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

/** Turns plain URLs and email addresses into links. */
function linkify(text: string) {
  const parts = text.split(LINK_RE);
  return parts.map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("http")) {
      return (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline-offset-2 hover:underline">
          {part}
        </a>
      );
    }
    return (
      <a key={i} href={`mailto:${part}`} className="text-primary underline-offset-2 hover:underline">
        {part}
      </a>
    );
  });
}

export default async function LegalDocument({ kind }: { kind: LegalKind }) {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("legal");
  const doc = getLegalDoc(kind, locale);
  const values = operatorDetails(t("operatorFallback"));
  const f = (s: string) => linkify(fill(s, values));

  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${doc.updated}T00:00:00Z`));

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{doc.title}</h1>
        <p className="text-sm text-default-500">
          {doc.updatedLabel}: <time dateTime={doc.updated}>{date}</time>
        </p>
      </header>

      <div className="flex flex-col gap-8 rounded-large border border-divider bg-content1 p-6 sm:p-8">
        <div className="flex flex-col gap-3 text-sm leading-relaxed text-default-700">
          {doc.intro.map((p, i) => (
            <p key={i}>{f(p)}</p>
          ))}
        </div>

        {doc.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-3 text-sm leading-relaxed text-default-700">
            <h2 className="text-base font-semibold text-foreground">{section.heading}</h2>
            {section.paragraphs?.map((p, i) => <p key={i}>{f(p)}</p>)}
            {section.list && (
              <ul className="ml-5 flex list-disc flex-col gap-2 marker:text-default-400">
                {section.list.map((item, i) => (
                  <li key={i}>{f(item)}</li>
                ))}
              </ul>
            )}
            {section.after && <p>{f(section.after)}</p>}
          </section>
        ))}
      </div>
    </article>
  );
}
