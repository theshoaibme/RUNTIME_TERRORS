import { t, type Locale } from '@cha-bagan/i18n';
import { Badge, Select } from './ui/primitives';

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
            <Select value={role} onChange={(e) => onRoleChange(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {t(locale, r.labelKey)}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t(locale, 'lang.label')}</span>
            <Select value={locale} onChange={(e) => onLocaleChange(e.target.value as Locale)}>
              <option value="en">{t(locale, 'lang.en')}</option>
              <option value="bn">{t(locale, 'lang.bn')}</option>
            </Select>
          </div>
        </div>
      </div>
    </header>
  );
}
