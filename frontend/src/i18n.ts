// Texts and formats. Every visible text comes from src/locales/<language>.json; a new
// language only needs a new file there (the bundler picks up every file in the folder).

export type Messages = Record<string, string>;

export const FALLBACK_LANGUAGE = "en";

/** Loads the messages of ``code`` (e.g. "de", "de-CH" -> "de"); falls back to English. */
export async function loadMessages(code: string): Promise<{ language: string; messages: Messages }> {
    const base = (code || FALLBACK_LANGUAGE).toLowerCase().split(/[-_]/)[0] ?? FALLBACK_LANGUAGE;
    const fallback = await importLocale(FALLBACK_LANGUAGE);
    if (base === FALLBACK_LANGUAGE) return { language: base, messages: fallback ?? {} };
    const own = await importLocale(base);
    if (!own) return { language: FALLBACK_LANGUAGE, messages: fallback ?? {} };
    // Keys missing in a translation show the English text instead of the key.
    return { language: base, messages: { ...fallback, ...own } };
}

async function importLocale(code: string): Promise<Messages | null> {
    if (!/^[a-z]{2,3}$/.test(code)) return null;
    try {
        const module = (await import(`./locales/${code}.json`)) as { default: Messages };
        return module.default;
    } catch {
        return null;
    }
}

export class Translator {
    private readonly numbers: Intl.NumberFormat;
    private readonly dates: Intl.DateTimeFormat;
    private readonly relative: Intl.RelativeTimeFormat;

    readonly language: string;
    private readonly messages: Messages;
    private readonly zhaTexts: boolean;
    private zhaVariant: Translator | null = null;

    constructor(language: string, messages: Messages, zhaTexts = false) {
        this.language = language;
        this.messages = messages;
        this.zhaTexts = zhaTexts;
        this.numbers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
        this.dates = new Intl.DateTimeFormat(language, { dateStyle: "short", timeStyle: "medium" });
        this.relative = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
    }

    /**
     * The same texts for an instance that reads ZHA: ``<key>@zha`` where the sentence
     * differs, otherwise the text with the product name exchanged. Only the template is
     * changed, never a value put into it (a device may be called "Zigbee2MQTT").
     */
    forZha(): Translator {
        if (this.zhaTexts) return this;
        this.zhaVariant ??= new Translator(this.language, this.messages, true);
        return this.zhaVariant;
    }

    /** Text of ``key`` with ``{name}`` placeholders filled in. */
    t(key: string, params: Record<string, string | number> = {}): string {
        let template = this.messages[key];
        if (template === undefined) return key;
        if (this.zhaTexts) template = this.messages[`${key}@zha`] ?? template.replaceAll("Zigbee2MQTT", "ZHA");
        return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
    }

    has(key: string): boolean {
        return key in this.messages;
    }

    /** Text of ``key`` when it exists, otherwise ``fallback`` (e.g. a code of the core as delivered). */
    textOr(key: string, fallback: string, params: Record<string, string | number> = {}): string {
        return this.has(key) ? this.t(key, params) : fallback;
    }

    number(value: number): string {
        return this.numbers.format(value);
    }

    /** Value with its unit text, e.g. "48 h". */
    withUnit(value: number, unitKey: string): string {
        return this.t("format.value_unit", { value: this.number(value), unit: this.t(unitKey) });
    }

    bytes(value: number): string {
        const mib = value / (1024 * 1024);
        if (mib >= 1024) return this.withUnit(mib / 1024, "unit.gib");
        return this.withUnit(mib, "unit.mib");
    }

    dateTime(ms: number): string {
        return this.dates.format(new Date(ms));
    }

    /** "5 Stunden": a length of time in its largest fitting unit. */
    span(ms: number): string {
        const minutes = Math.max(1, Math.round(ms / 60_000));
        const [value, unit] =
            minutes < 60
                ? [minutes, "minute"]
                : minutes < 1440
                  ? [Math.round(minutes / 60), "hour"]
                  : [Math.round(minutes / 1440), "day"];
        return new Intl.NumberFormat(this.language, { style: "unit", unit, unitDisplay: "long" }).format(value);
    }

    /** "vor 5 Minuten" relative to ``now``. */
    ago(ms: number, now: number = Date.now()): string {
        const seconds = Math.round((ms - now) / 1000);
        const abs = Math.abs(seconds);
        if (abs < 60) return this.relative.format(seconds, "second");
        if (abs < 3600) return this.relative.format(Math.round(seconds / 60), "minute");
        if (abs < 86400) return this.relative.format(Math.round(seconds / 3600), "hour");
        return this.relative.format(Math.round(seconds / 86400), "day");
    }
}
