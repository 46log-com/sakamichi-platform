import { useLanguage } from "@/i18n/use-language";
import { miguriTranslator } from "@/i18n/miguri";

/** Unverified Music wins, as one line of small print. The extension checks orders on every Music sync (1.1.29.8+). */
export default function OrderCheckNotice({ count }: { count: number }) {
  const tr = miguriTranslator(useLanguage());
  if (count <= 0) return null;
  return (
    <p className="text-xs leading-5 text-[var(--text-secondary)]">
      {tr("musicUnverified", { n: count })}
    </p>
  );
}
