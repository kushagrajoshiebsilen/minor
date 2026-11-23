import React from 'react';
import { Globe, ArrowRight } from 'lucide-react';
import { getLanguageMeta, getTranslations } from '../i18n/languages';

export default function EditorialNavbar({
  currentRoute,
  onNavigate,
  language,
  onOpenLanguage,
  artisanName,
  onOpenLogin,
  onOpenDashboard,
  onLogout,
}) {
  const langMeta = getLanguageMeta(language);
  const t = getTranslations(language);

  return (
    <header className="sticky top-0 z-40 w-full bg-transparent border-b border-[#2B3A67]/10 backdrop-blur-xs">
      <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between">
        {/* Real KarigarBazaar Logo at Left */}
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <span className="w-8 h-8 rounded-sm bg-[#B5532A] text-white flex items-center justify-center font-display text-lg font-bold">
            K
          </span>
          <span className="font-display text-2xl font-semibold tracking-tight text-[#2B3A67]">
            {t.appName}
          </span>
        </button>

        {/* Center Links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#2B3A67]">
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className={`transition hover:text-[#B5532A] cursor-pointer ${
              currentRoute === 'shop' ? 'text-[#B5532A] font-semibold' : ''
            }`}
          >
            {t.shopCrafts}
          </button>
          <a
            href="#how-it-works"
            onClick={(e) => {
              if (currentRoute !== 'landing') {
                e.preventDefault();
                onNavigate('landing');
                setTimeout(() => {
                  document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
                }, 100);
              }
            }}
            className="transition hover:text-[#B5532A] cursor-pointer"
          >
            {t.howItWorks}
          </a>
          <button
            type="button"
            onClick={onOpenLogin}
            className={`transition hover:text-[#B5532A] cursor-pointer ${
              currentRoute === 'login' ? 'text-[#B5532A] font-semibold' : ''
            }`}
          >
            {t.login}
          </button>
        </nav>

        {/* Right: Language switcher and Login / Profile */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenLanguage}
            className="flex items-center gap-1.5 text-xs text-[#2B3A67] hover:text-[#B5532A] border border-[#2B3A67]/20 px-3 py-1.5 rounded-sm bg-[#F6EFE4]/40 hover:bg-[#F6EFE4]/70 transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#D9A441]" />
            <span className="font-medium">{langMeta.nativeName}</span>
          </button>

          {artisanName ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenDashboard || onOpenLogin}
                className="text-xs font-semibold uppercase tracking-wider text-[#2B3A67] hover:text-[#B5532A] transition cursor-pointer flex items-center gap-1 bg-white/60 border border-[#2B3A67]/20 px-3 py-1.5 rounded-full"
                title="Go to Dashboard"
              >
                <span className="truncate max-w-[120px]">{artisanName}</span>
                <ArrowRight className="w-3 h-3 text-[#B5532A]" />
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="text-xs font-semibold text-[#B5532A] hover:underline cursor-pointer"
                title="Switch account or open login"
              >
                {t.login}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="text-xs font-semibold uppercase tracking-wider text-[#2B3A67] hover:text-[#B5532A] transition cursor-pointer flex items-center gap-1"
            >
              <span>{t.login}</span>
              <ArrowRight className="w-3 h-3 text-[#B5532A]" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
