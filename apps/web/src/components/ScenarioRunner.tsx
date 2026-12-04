import { t, type Locale } from '@cha-bagan/i18n';
import { Button, Card, CardTitle, Select } from './ui/primitives';

export interface ScenarioItem {
  id: string;
  name: string;
  category: string;
  description: string;
}

export function ScenarioRunner({
  locale,
  scenarios,
  selected,
  onSelect,
  onReplay,
  onReset,
  loading,
}: {
  locale: Locale;
  scenarios: ScenarioItem[];
  selected: string;
  onSelect: (id: string) => void;
  onReplay: () => void;
  onReset: () => void;
  loading: boolean;
}) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <CardTitle>{t(locale, 'scenario.title')}</CardTitle>
        <p className="text-xs text-slate-500">
          {scenarios.find((s) => s.id === selected)?.description ?? t(locale, 'scenario.empty')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={selected} onChange={(e) => onSelect(e.target.value)}>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} — {s.name} ({s.category})
            </option>
          ))}
        </Select>
        <Button onClick={onReplay} disabled={loading}>
          {loading ? t(locale, 'scenario.replaying') : t(locale, 'scenario.replay')}
        </Button>
        <Button variant="secondary" onClick={onReset} disabled={loading}>
          {t(locale, 'scenario.reset')}
        </Button>
      </div>
    </Card>
  );
}
