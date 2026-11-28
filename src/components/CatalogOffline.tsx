'use client';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useLang } from '@/context/LangContext';

/** Nothing saved yet and no connection: say so, with a retry button —
 *  instead of a skeleton that never ends. */
export default function CatalogOffline({ onRetry }: { onRetry: () => void }) {
  const { lang } = useLang();
  const t = (fr: string, en: string, ar: string) => (lang === 'en' ? en : lang === 'ar' ? ar : fr);
  return (
    <div className="text-center py-20 text-gray-500">
      <WifiOff size={44} className="mx-auto mb-4 text-gray-300" />
      <p className="font-bold text-gray-800">{t('Pas de connexion', 'No connection', 'لا يوجد اتصال')}</p>
      <p className="text-sm mt-1">
        {t('Vérifiez votre réseau puis réessayez.', 'Check your network and try again.', 'تحقق من الشبكة ثم أعد المحاولة.')}
      </p>
      <button onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white font-bold
                   rounded-2xl text-sm hover:bg-blue-800 transition shadow-md shadow-blue-200">
        <RefreshCw size={15} /> {t('Réessayer', 'Retry', 'إعادة المحاولة')}
      </button>
    </div>
  );
}
