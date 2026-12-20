'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';

interface EthnicityFilterProps {
  initialEthnicity?: string[];
  onUpdate?: (ethnicity: string[]) => void;
}

const ETHNICITIES = [
  'White', 'Black', 'Latino/Hispanic', 'Asian', 'Middle Eastern', 'Native American',
  'Pacific Islander', 'South Asian', 'East Asian', 'Southeast Asian', 'Mixed',
  'Other'
];

export function EthnicityFilter({ initialEthnicity = [], onUpdate }: EthnicityFilterProps) {
  const t = useTranslations('edit');
  const tp = useTranslations('profile');
  const [selected, setSelected] = useState<string[]>(initialEthnicity);
  const [loading, setLoading] = useState(false);

  const toggleEthnicity = async (ethnicity: string) => {
    const updated = selected.includes(ethnicity)
      ? selected.filter((e) => e !== ethnicity)
      : [...selected, ethnicity];
    
    setSelected(updated);
    
    setLoading(true);
    try {
      const res = await fetch('/api/me/profile-attrs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ethnicity: updated }),
      });

      if (!res.ok) {
        setSelected(selected);
        console.error('Failed to update ethnicity');
        return;
      }

      onUpdate?.(updated);
    } catch (err) {
      setSelected(selected);
      console.error('Error updating ethnicity:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">
        {tp('ethnicity')} <span className="font-normal normal-case tracking-normal text-fg-4">{t('optionalParen')}</span>
      </label>
      <div className="grid grid-cols-2 gap-1.5">
        {ETHNICITIES.map((eth) => {
          const on = selected.includes(eth);
          return (
            <button
              key={eth}
              type="button"
              onClick={() => toggleEthnicity(eth)}
              disabled={loading}
              aria-pressed={on}
              className={`chip justify-center ${on ? 'chip-selected' : ''} disabled:opacity-50`}
            >
              {eth}
            </button>
          );
        })}
      </div>
    </div>
  );
}
