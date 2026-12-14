import React, { useState } from 'react';
import { ArrowLeft, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import { translations } from '../i18n/translations';

interface AdminLoginProps {
  onBackToPortfolio: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onBackToPortfolio }) => {
  const { lang, authUser, isAdmin, signInWithGoogle, logoutAdmin } = usePortfolio();
  const t = translations[lang];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        setError(t.adminLogin.unauthorizedDomain);
      } else if (code !== 'auth/popup-closed-by-user') {
        setError(t.adminLogin.errorGeneric);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError('');
    setLoading(true);
    try {
      await logoutAdmin();
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        setError(t.adminLogin.unauthorizedDomain);
      } else if (code !== 'auth/popup-closed-by-user') {
        setError(t.adminLogin.errorGeneric);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen flex items-center justify-center px-4 pt-24 pb-16 bg-slate-50 dark:bg-[#030712] overflow-hidden transition-colors duration-300">
      {/* Futuristic Blue Ambient Backdrop */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-1/4 start-1/4 w-[440px] h-[440px] rounded-full bg-blue-500/15 dark:bg-blue-600/20 blur-[140px]" />
        <div className="absolute bottom-1/4 end-1/4 w-[380px] h-[380px] rounded-full bg-cyan-500/10 dark:bg-cyan-500/15 blur-[130px]" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white/90 dark:bg-[#071124]/90 backdrop-blur-xl border border-slate-200 dark:border-blue-500/35 p-7 sm:p-9 shadow-xl dark:shadow-[0_0_50px_rgba(37,99,235,0.22)]">
        <div className="flex items-center justify-between gap-3 mb-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t.adminLogin.badge}</span>
          </span>

          <button
            type="button"
            onClick={onBackToPortfolio}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{t.adminLogin.backToPortfolio}</span>
          </button>
        </div>

        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-[0_0_28px_rgba(37,99,235,0.45)] mb-5">
          <ShieldCheck className="w-6 h-6" />
        </div>

        <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
          {t.adminLogin.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.adminLogin.subtitle}
        </p>

        {authUser && !isAdmin ? (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{t.adminLogin.wrongAccountTitle}</span>
              </div>
              <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-200/90">
                <span className="font-[var(--font-mono)] font-semibold">
                  {authUser.email}
                </span>{' '}
                {t.adminLogin.wrongAccountMsg}
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleSwitchAccount}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-cyan-500 shadow-[0_0_24px_rgba(37,99,235,0.45)] transition-all disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.adminLogin.switchAccountBtn}</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-full text-sm font-semibold text-slate-900 dark:text-white bg-white dark:bg-[#0B1B3B] border border-slate-300 dark:border-blue-500/40 hover:border-blue-500 dark:hover:border-cyan-400 shadow-sm hover:shadow-[0_0_24px_rgba(37,99,235,0.3)] transition-all disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>
                {loading ? t.adminLogin.signingInBtn : t.adminLogin.googleBtn}
              </span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
};
