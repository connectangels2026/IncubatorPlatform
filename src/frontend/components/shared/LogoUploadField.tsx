'use client';

import React, { useRef, useState } from 'react';
import { Upload, Trash2, Building2 } from 'lucide-react';

interface LogoUploadFieldProps {
  label?: string;
  previewUrl: string | null;
  fileName?: string;
  onSelectFile: (file: File | null, previewUrl: string | null) => void;
  maxSizeMb?: number;
}

export default function LogoUploadField({
  label = 'Organization Logo',
  previewUrl,
  fileName,
  onSelectFile,
  maxSizeMb = 2,
}: LogoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, SVG, or WebP).');
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`Logo must be ${maxSizeMb}MB or smaller.`);
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      onSelectFile(file, reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">{label}</label>
      <div className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
          {previewUrl ? (
            <img src={previewUrl} alt="Logo preview" className="w-full h-full object-cover" />
          ) : (
            <Building2 className="w-5 h-5 text-slate-300" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>{previewUrl ? 'Change Logo' : 'Upload Logo'}</span>
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onSelectFile(null, null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {fileName ? fileName : `PNG, JPG, SVG or WebP (max ${maxSizeMb}MB, optional)`}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
