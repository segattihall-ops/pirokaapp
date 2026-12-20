'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

export function HealthUpload({ onSuccess }: { onSuccess?: () => void }) {
  const t = useTranslations('health');
  const [file, setFile] = useState<File | null>(null);
  const [testType, setTestType] = useState<'hiv' | 'sti'>('hiv');
  const [testDate, setTestDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleUpload = async () => {
    if (!file || !testDate) {
      setError(t('upload.selectFileError'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64 = (e.target?.result as string).split(',')[1];

        const res = await fetch('/api/health', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            testType,
            testDate,
          }),
        });

        if (!res.ok) {
          const data = await res.json();
          setError(data.error || t('upload.uploadFailed'));
          return;
        }

        const data = await res.json();
        setVerified(data.verified);
        setFile(null);
        setTestDate('');

        if (onSuccess) onSuccess();
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setError(t('upload.uploadFailedRetry'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (verified) {
    return (
      <div className="rounded-lg border border-green/30 bg-green/10 p-4 text-center">
        <p className="text-[13px] font-medium text-green">{t('upload.verifiedMessage')}</p>
      </div>
    );
  }

  return (
    <div className="glass space-y-4 rounded-lg p-4">
      <div>
        <label className="text-[12px] font-semibold text-fg-2">{t('upload.testType')}</label>
        <select
          value={testType}
          onChange={e => setTestType(e.target.value as 'hiv' | 'sti')}
          className="mt-2 w-full rounded-lg border border-line-2 bg-white/5 px-3 py-2 text-[13px] text-white focus:border-green focus:outline-none"
        >
          <option value="hiv">{t('upload.hivTest')}</option>
          <option value="sti">{t('upload.stiPanel')}</option>
        </select>
      </div>

      <div>
        <label className="text-[12px] font-semibold text-fg-2">{t('upload.testDate')}</label>
        <input
          type="date"
          value={testDate}
          onChange={e => setTestDate(e.target.value)}
          className="mt-2 w-full rounded-lg border border-line-2 bg-white/5 px-3 py-2 text-[13px] text-white focus:border-green focus:outline-none"
        />
      </div>

      <div>
        <label className="text-[12px] font-semibold text-fg-2">{t('upload.resultPhoto')}</label>
        <input
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="mt-2 w-full text-[12px] text-fg-4 file:mr-2 file:rounded file:border-0 file:bg-green file:px-3 file:py-1 file:text-[12px] file:font-medium file:text-ink-950"
        />
        {file && <p className="mt-1 text-[11px] text-fg-3">{file.name}</p>}
      </div>

      {error && <p className="text-[12px] text-red-400">{error}</p>}

      <button
        onClick={handleUpload}
        disabled={!file || !testDate || loading}
        className="w-full rounded-lg bg-green py-2 font-medium text-ink-950 disabled:opacity-50"
      >
        {loading ? t('upload.verifying') : t('upload.uploadVerify')}
      </button>

      <p className="text-[11px] text-fg-4">{t('upload.note')}</p>
    </div>
  );
}
