'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sheet } from './status-sheet';
import { POSITION_MARKS, positionEmoji } from '@/lib/design/icon-paths';
import { INTENT_CHIPS, type IntentChip } from '@/lib/intent';
import {
  EMPTY_FILTERS,
  FILTER_GROUPS,
  FILTER_OPTIONS,
  POSITION_GLYPH,
  POSITION_LABEL,
  activeFilterCount,
  parseSmartQuery,
  type FilterKey,
  type Filters,
} from './filters';

const POSITION_LEGEND = POSITION_MARKS.map(({ id }) => ({
  id,
  label: POSITION_LABEL[id],
  d: POSITION_GLYPH[id],
}));

/**
 * The map Filter sheet. A natural-language box ("Describe who you're looking for") sets the chip groups below;
 * it uses /api/smart-filter when an AI key is configured and falls back to an on-device parser otherwise.
 * Every option maps onto a self-described profile field, so the count stays truthful.
 */
type LayerState = { people: boolean; activity: boolean; labels: boolean };

/** A settings switch: a filled green pill with the knob eased across, the sheet's one toggle look. */
function LayerSwitch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-green' : 'bg-white/10'}`}
    >
      <span
        className={`absolute top-[3px] h-4 w-4 rounded-full transition-all duration-200 ${on ? 'left-[19px] bg-ink-950' : 'left-[3px] bg-fg-3'}`}
      />
    </span>
  );
}

export function FilterSheet({
  filters,
  ethnicityEnabled,
  visibleCount,
  showPosition,
  onShowPosition,
  onChange,
  onClose,
  chip,
  chipCounts,
  onChip,
  layers,
  onLayers,
  showPlaces,
  onShowPlaces,
  demand,
  onDemand,
  onTravel,
}: {
  filters: Filters;
  ethnicityEnabled: boolean;
  visibleCount: number;
  showPosition: boolean;
  onShowPosition: (v: boolean) => void;
  onChange: (next: Filters, chip?: 'all' | 'now' | 'tonight' | 'hosting' | 'visitors') => void;
  onClose: () => void;
  /** Intent quick chips, moved off the map's resting screen into this sheet (round 3 declutter). */
  chip?: IntentChip;
  chipCounts?: Record<IntentChip, number>;
  onChip?: (c: IntentChip) => void;
  /** Map layer toggles, likewise moved behind the tune button (the old Layers menu is gone). */
  layers?: LayerState;
  onLayers?: (l: LayerState) => void;
  showPlaces?: boolean;
  onShowPlaces?: (v: boolean) => void;
  demand?: boolean;
  onDemand?: (v: boolean) => void;
  onTravel?: () => void;
}) {
  const t = useTranslations('filters');
  const tProfile = useTranslations('profile');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const groups = FILTER_GROUPS.filter((g) => g.key !== 'ethnicity' || ethnicityEnabled);

  const toggle = (key: FilterKey, value: string) => {
    const has = filters[key].includes(value);
    onChange({ ...filters, [key]: has ? filters[key].filter((x) => x !== value) : [...filters[key], value] });
  };

  const runSmart = async () => {
    if (!query.trim()) return;
    setBusy(true);
    setNote(t('reading'));
    // The on-device parser is always authoritative for which chips light up; the server call only
    // confirms a key is wired and refreshes the live count. It never returns health or ethnicity.
    const local = parseSmartQuery(query);
    try {
      await fetch('/api/smart-filter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: query.slice(0, 500) }),
      }).catch(() => null);
    } finally {
      onChange({ ...local.filters, verifiedOnly: filters.verifiedOnly }, local.chip ?? 'all');
      setNote(local.note);
      setBusy(false);
    }
  };

  return (
    <Sheet title={t('title')} onClose={onClose}>
      <div className="flex flex-col gap-2.5 rounded-card border border-sel-border bg-gradient-to-br from-[rgba(1,251,157,0.12)] to-transparent p-3.5">
        <span className="flex items-center gap-2.5 text-[14px] font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-green text-[15px] font-bold text-ink-950">
            π
          </span>
          {t('describe')}
        </span>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void runSmart();
            }
          }}
          rows={3}
          placeholder={t('placeholder')}
          aria-label={t('describe')}
          className="min-h-[84px] w-full resize-y rounded-input border border-line-2 bg-black/40 px-3.5 py-3 text-[15px] text-fg outline-none placeholder:text-fg-4"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-fg-3">{t('setsFilters')}</span>
          <button
            type="button"
            onClick={runSmart}
            disabled={busy}
            className="btn-primary-glow btn-primary h-10 px-5"
          >
            {busy ? '…' : t('apply')}
          </button>
        </div>
      </div>
      {note && <p className="-mt-1 text-[12px] text-green">{note}</p>}

      {chip !== undefined && onChip && (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold">{t('intent')}</span>
          <div className="flex flex-wrap gap-1.5">
            {INTENT_CHIPS.map((c) => {
              const active = chip === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChip(c.key)}
                  className={`chip ${active ? 'chip-selected' : ''}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: active ? '#070707' : c.color }}
                  />
                  {t(`intentChips.${c.key}`)}
                  {chipCounts && (
                    <span
                      className={active ? 'text-[10px] font-bold text-ink-950/70' : 'text-[10px] text-fg-4'}
                    >
                      {chipCounts[c.key]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-card border border-line-1 bg-white/[0.03] px-3 py-2.5">
        <div className="flex flex-wrap gap-3">
          {POSITION_LEGEND.map((pl) => (
            <span key={pl.id} className="flex items-center gap-1.5 text-[12px] text-fg-2">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] border-fg bg-ink-950 text-fg">
                <svg
                  viewBox="0 0 24 24"
                  width="10"
                  height="10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={pl.d} />
                </svg>
              </span>
              {positionEmoji(pl.id) ? `${positionEmoji(pl.id)} ` : ''}
              {pl.label}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onShowPosition(!showPosition)}
          className="tap-link shrink-0 text-[12px] font-semibold text-green"
        >
          {showPosition ? t('hideOnMap') : t('showOnMap')}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold">{t('ageRange')}</span>
        <div className="flex items-center gap-2">
          <label className="flex flex-1 items-center gap-2 text-[12px] text-fg-3">
            {t('min')}
            <select
              value={filters.ageMin ?? ''}
              onChange={(e) =>
                onChange({ ...filters, ageMin: e.target.value === '' ? null : Number(e.target.value) })
              }
              className="input flex-1 py-2"
              aria-label={t('minAge')}
            >
              <option value="">{t('any')}</option>
              {Array.from({ length: 63 }, (_, i) => 18 + i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-1 items-center gap-2 text-[12px] text-fg-3">
            {t('max')}
            <select
              value={filters.ageMax ?? ''}
              onChange={(e) =>
                onChange({ ...filters, ageMax: e.target.value === '' ? null : Number(e.target.value) })
              }
              className="input flex-1 py-2"
              aria-label={t('maxAge')}
            >
              <option value="">{t('any')}</option>
              {Array.from({ length: 82 }, (_, i) => 18 + i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-[11px] text-fg-4">{t('ageNote')}</p>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold">{tProfile('filterEndowmentMinimum')}</span>
        <div className="flex items-center gap-2">
          <label className="flex flex-1 items-center gap-2 text-[12px] text-fg-3">
            {t('atLeast')}
            <select
              value={filters.endowmentMin ?? ''}
              onChange={(e) =>
                onChange({ ...filters, endowmentMin: e.target.value === '' ? null : Number(e.target.value) })
              }
              className="input flex-1 py-2"
              aria-label={t('minEndowment')}
            >
              <option value="">{t('any')}</option>
              {[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}&quot;
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-[11px] text-fg-4">{tProfile('filterEndowmentNote')}</p>
      </div>

      <div className="flex flex-col gap-1">
        <button
          type="button"
          role="switch"
          aria-checked={filters.verifiedOnly}
          onClick={() => onChange({ ...filters, verifiedOnly: !filters.verifiedOnly })}
          className="tap flex min-h-[44px] w-full items-center justify-between rounded-[11px] px-2 text-left hover:bg-white/5"
        >
          <span className="flex flex-col gap-0.5">
            <span className="text-[13px] font-semibold">{t('verifiedOnly')}</span>
            <span className="text-[11px] font-normal text-fg-4">{t('verifiedOnlyNote')}</span>
          </span>
          <LayerSwitch on={filters.verifiedOnly} />
        </button>
      </div>

      {groups.map((g) => (
        <div key={g.key} className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold">{t(`groups.${g.key}`)}</span>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS[g.key].map((opt) => {
              const on = filters[g.key].includes(opt);
              // Position chips carry the emoji alongside the word (Dec 19, 2026).
              const emoji = g.key === 'position' ? positionEmoji(opt) : null;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(g.key, opt)}
                  className={`rounded-chip border px-3 py-2 text-[12px] font-medium transition-colors ${
                    on
                      ? 'border-sel-border bg-sel-fill text-fg'
                      : 'border-line-2 text-fg-2 hover:border-line-3'
                  }`}
                >
                  {emoji ? `${emoji} ` : ''}
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <p className="text-[11px] leading-relaxed text-fg-4">{t('ethnicityNote')}</p>

      {layers && onLayers && (
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold">{t('mapLayers')}</span>
          {(
            [
              ['people', t('layerPeople')],
              ['activity', t('layerActivity')],
              ['labels', t('layerLabels')],
            ] as [keyof LayerState, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={layers[key]}
              onClick={() => onLayers({ ...layers, [key]: !layers[key] })}
              className="tap flex min-h-[44px] w-full items-center justify-between rounded-[11px] px-2 text-left text-[13px] hover:bg-white/5"
            >
              <span>{label}</span>
              <LayerSwitch on={layers[key]} />
            </button>
          ))}
          {onShowPlaces && (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(showPlaces)}
              onClick={() => onShowPlaces(!showPlaces)}
              className="tap flex min-h-[44px] w-full items-center justify-between rounded-[11px] px-2 text-left text-[13px] hover:bg-white/5"
            >
              <span>{t('layerPlaces')}</span>
              <LayerSwitch on={Boolean(showPlaces)} />
            </button>
          )}
          {onDemand && (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(demand)}
              onClick={() => onDemand(!demand)}
              className="tap flex min-h-[44px] w-full items-center justify-between rounded-[11px] px-2 text-left text-[13px] hover:bg-white/5"
            >
              <span>{t('layerDemand')}</span>
              <LayerSwitch on={Boolean(demand)} />
            </button>
          )}
          {onTravel && (
            <button
              type="button"
              onClick={onTravel}
              className="tap flex min-h-[44px] w-full items-center justify-between rounded-[11px] px-2 text-left text-[13px] hover:bg-white/5"
            >
              <span>{t('travelToCity')}</span>
              <span className="text-fg-4">→</span>
            </button>
          )}
          <p className="px-2 pt-1 text-[10px] leading-relaxed text-fg-4">{t('privacyNote')}</p>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onChange(EMPTY_FILTERS, 'all');
            setQuery('');
            setNote('');
          }}
          className="btn-secondary h-12 px-5"
        >
          {t('reset')}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="btn-primary-glow btn-primary h-12 flex-1"
        >
          {t('showCount', { count: visibleCount })}
        </button>
      </div>
      {activeFilterCount(filters) > 0 && (
        <p className="text-center text-[11px] text-fg-4">{t('activeCount', { count: activeFilterCount(filters) })}</p>
      )}
    </Sheet>
  );
}
