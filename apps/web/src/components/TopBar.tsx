import { t, type Locale } from '@cha-bagan/i18n';
import { Badge } from './ui/badge';
import { NativeSelect, NativeSelectOption } from './ui/native-select';

export type Role = string;

export interface RoleOption {
  id: Role;
  labelKey: string;
}

export function TopBar({
  locale,
  onLocaleChange,
  role,
  onRoleChange,
  roles = [],
  degradedReasons,
}: {
  locale: Locale;
  onLocaleChange: (l: Locale) => void;
  role: Role;
  onRoleChange: (r: Role) => void;
  roles?: RoleOption[];
  degradedReasons: string[];
}) {
  return (
    <header className="bg-white px-6 py-4">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">{t(locale, 'app.title')}</h1>
          <p className="text-xs text-slate-500">
            {t(locale, 'app.subtitle')} · {t(locale, 'app.timezone')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {degradedReasons.length > 0 ? (
            <Badge variant="warning">
              {t(locale, 'app.degradedBanner', { reason: degradedReasons.join('; ') })}
            </Badge>
          ) : (
            <Badge variant="success">{t(locale, 'app.healthyStatus')}</Badge>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t(locale, 'role.label')}</span>
            <NativeSelect value={role} onChange={(e) => onRoleChange(e.target.value)}>
              {roles.map((r) => (
                <NativeSelectOption key={r.id} value={r.id}>
                  {t(locale, r.labelKey)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t(locale, 'lang.label')}</span>
            <NativeSelect value={locale} onChange={(e) => onLocaleChange(e.target.value as Locale)}>
              <NativeSelectOption value="en">{t(locale, 'lang.en')}</NativeSelectOption>
              <NativeSelectOption value="bn">{t(locale, 'lang.bn')}</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>
      </div>
    </header>
  );
}
