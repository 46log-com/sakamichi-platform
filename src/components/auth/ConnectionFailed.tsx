import { WifiOff } from 'lucide-react';
import { initAuth } from '@/stores/auth';
import { useLanguage } from '@/i18n/use-language';
import { t } from '@/i18n';

/** Shown instead of an endless spinner when the sign-in check could not reach the server. */
export default function ConnectionFailed() {
  const lang = useLanguage();
  return (
    <div role="alert" className="max-w-md mx-auto py-16 text-center">
      <WifiOff size={32} className="mx-auto text-[var(--text-tertiary)] mb-3" />
      <p className="text-sm text-[var(--text-secondary)]">{t('auth.unreachable', lang)}</p>
      <button
        onClick={() => { void initAuth(); }}
        className="mt-4 px-4 py-2 text-sm font-medium text-white rounded-lg cursor-pointer"
        style={{ backgroundColor: 'var(--color-brand-nogi)' }}
      >
        {t('auth.retry', lang)}
      </button>
    </div>
  );
}
