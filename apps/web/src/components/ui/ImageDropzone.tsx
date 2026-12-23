import React, { useRef, useState } from 'react';
import { UploadCloud, X, Image as ImageIcon } from 'lucide-react';
import { apiRequest, cn } from '../../lib/api';

interface ImageDropzoneProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  hint?: string;
  optional?: boolean;
  className?: string;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
const MAX_MB = 8;

export function ImageDropzone({ label, value, onChange, hint, optional, className }: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = async (file: File) => {
    setError(null);
    if (!ACCEPTED_TYPES.includes(file.type.toLowerCase())) {
      setError('Please drop a JPG, PNG, WebP, or AVIF image.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`Image must be ${MAX_MB} MB or smaller.`);
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });

      const res = await apiRequest<{ data: { url: string } }>('/media/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64: dataUrl,
        }),
      });
      onChange(res.data.url);
    } catch (err) {
      setError((err as Error).message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  };

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void uploadFile(file);
    e.target.value = '';
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between">
        <label className="text-xs uppercase tracking-[0.12em] text-ink-3">
          {label} {optional && <span className="lowercase text-ink-3/70">(optional)</span>}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 text-[11px] text-ink-3 hover:text-red-700"
          >
            <X className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={cn(
          'relative flex min-h-[132px] cursor-pointer flex-col items-center justify-center overflow-hidden border-2 border-dashed p-3 text-center transition',
          dragging
            ? 'border-glow bg-glow/10'
            : value
              ? 'border-stone bg-paper-2/40 hover:border-ink'
              : 'border-stone bg-paper-2/30 hover:border-ink'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          onChange={handlePick}
          className="hidden"
        />

        {uploading ? (
          <div className="space-y-2 py-4">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-stone border-t-glow" />
            <p className="text-xs text-ink-2">Uploading image...</p>
          </div>
        ) : value ? (
          <div className="flex w-full items-center gap-3 text-left">
            <img
              src={value}
              alt="Preview"
              className="h-24 w-24 shrink-0 border border-stone bg-paper object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <ImageIcon className="h-3.5 w-3.5 text-glow" /> Image ready
              </p>
              <p className="truncate font-mono text-[10px] text-ink-3">{value}</p>
              <p className="text-[11px] text-ink-2">Drag a new image here or click to replace.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 py-3">
            <UploadCloud className={cn('mx-auto h-7 w-7', dragging ? 'text-glow' : 'text-ink-3')} />
            <p className="text-sm font-medium text-ink">
              {dragging ? 'Drop image here' : 'Drag & drop image, or click to browse'}
            </p>
            <p className="text-[11px] text-ink-3">{hint || `JPG, PNG, WebP, or AVIF · Max ${MAX_MB} MB`}</p>
          </div>
        )}
      </div>

      {/* Optional direct URL paste fallback */}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Or paste an image URL (e.g. /media/prod-surya.jpg or https://...)"
        className="w-full border border-stone/70 bg-paper px-3 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none"
      />

      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
