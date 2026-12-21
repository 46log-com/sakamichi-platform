import { useLanguage } from "@/i18n/use-language";
import { miguriTranslator } from "@/i18n/miguri";

/** Unverified Music wins, as one line of small print. The extension checks orders on every Music sync (1.1.29.8+). */
export default function OrderCheckNotice({ count, legacy }: { count: number; legacy: number }) {
  const tr = miguriTranslator(useLanguage());
  if (count <= 0) return null;
  return (
    <p className="text-xs leading-5 text-[var(--text-secondary)]">
      {tr("musicUnverified", { n: count })}
      {legacy > 0 && <span className="block">{tr("musicLegacy", { n: legacy, yen: (legacy * 1200).toLocaleString("ja-JP") })}</span>}
    </p>
  );
}
