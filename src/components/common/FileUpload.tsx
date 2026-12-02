import React, { useCallback } from 'react';
import { Upload, X, File, ImageIcon } from 'lucide-react';

export interface ExistingFile {
  name: string;
  url: string;
  size?: number | null;
}

interface FileUploadProps {
  label: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSize?: number;
  files: File[];
  onChange: (files: File[]) => void;
  existingFiles?: ExistingFile[];
  onRemoveExisting?: (url: string) => void;
  hint?: string;
  required?: boolean;
  showCount?: boolean;
  uploading?: boolean;
  error?: string;
}

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function FileIcon({ name }: { name: string }) {
  const ext = name.split('.').pop()?.toLowerCase();
  if (['jpg', 'jpeg', 'png'].includes(ext ?? '')) return <ImageIcon className="w-4 h-4 text-blue-500" />;
  return <File className="w-4 h-4 text-orange-500" />;
}

export default function FileUpload({
  label,
  accept = '.pdf,.doc,.docx,.jpg,.jpeg,.png',
  multiple = false,
  maxFiles = 5,
  maxSize = 5 * 1024 * 1024,
  files,
  onChange,
  existingFiles = [],
  onRemoveExisting,
  hint,
  required,
  showCount = false,
  uploading = false,
  error,
}: FileUploadProps) {
  const [dragOver, setDragOver] = React.useState(false);

  const totalFiles = files.length + existingFiles.length;
  const remainingSlots = Math.max(0, maxFiles - totalFiles);
  const [overflowMsg, setOverflowMsg] = React.useState<string | null>(null);

  const addFiles = useCallback((incoming: FileList | null) => {
    if (!incoming) return;
    setOverflowMsg(null);
    const validExt = accept.split(',').map((a) => a.trim().toLowerCase().replace(/^\./, ''));
    const validFiles = Array.from(incoming).filter((f) => {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      return validExt.includes(ext);
    });
    const sizeFiltered = validFiles.filter(
      (f) => f.size <= maxSize && !files.find((e) => e.name === f.name && e.size === f.size)
    );
    if (multiple) {
      const spaceLeft = Math.max(0, maxFiles - existingFiles.length - files.length);
      if (sizeFiltered.length > spaceLeft) {
        setOverflowMsg(`You can upload at most ${maxFiles} file${maxFiles > 1 ? 's' : ''} for this section. ${sizeFiltered.length - spaceLeft} file(s) were not added.`);
      }
      const merged = [...files, ...sizeFiltered].slice(0, Math.max(0, maxFiles - existingFiles.length));
      onChange(merged);
    } else {
      const picked = sizeFiltered[0] ?? files[0];
      onChange(picked ? [picked] : []);
    }
  }, [files, multiple, maxFiles, maxSize, onChange, existingFiles.length, accept]);

  const removeFile = (idx: number) => {
    const updated = files.filter((_, i) => i !== idx);
    onChange(updated);
  };

  return (
    <div>
      <label className="label">
        {label}
        {required && <span className="text-red-500 ml-1">*</span>}
      </label>

      {remainingSlots > 0 && !uploading && (
        <label
          className={`drop-zone block ${dragOver ? 'border-royal-500 bg-blue-50' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
        >
          <input
            type="file"
            accept={accept}
            multiple={multiple}
            className="sr-only"
            onChange={(e) => addFiles(e.target.files)}
          />
          <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600">
            <span className="text-royal-500 font-semibold">Click to upload</span> or drag and drop
          </p>
          {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
          <p className="text-xs text-gray-400 mt-1">
            {accept.split(',').join(', ').toUpperCase().replace(/\./g, '')} &mdash; Max {formatBytes(maxSize)}
            {multiple && ` &mdash; Up to ${maxFiles} files`}
          </p>
        </label>
      )}

      {uploading && (
        <div className="mt-2 flex items-center gap-2 text-sm text-royal-500">
          <span className="w-4 h-4 border-2 border-royal-500 border-t-transparent rounded-full animate-spin" />
          Uploading...
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 mt-2 font-medium">{error}</p>
      )}

      {showCount && multiple && (
        <div className={`text-xs font-medium mt-2 ${totalFiles >= maxFiles ? 'text-green-600' : 'text-gray-500'}`}>
          {totalFiles} of {maxFiles} files uploaded{totalFiles >= maxFiles ? ' — limit reached' : ''}
        </div>
      )}

      {overflowMsg && (
        <p className="text-xs text-red-600 mt-2 font-medium">{overflowMsg}</p>
      )}

      {existingFiles.length > 0 && (
        <ul className="mt-3 space-y-2">
          {existingFiles.map((f, i) => (
            <li key={`ex-${i}`} className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              <FileIcon name={f.name} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-navy-900 font-medium truncate">{f.name}</p>
                <p className="text-xs text-green-600">{f.size ? formatBytes(f.size) : 'Saved'} &middot; Uploaded</p>
              </div>
              {onRemoveExisting && (
                <button
                  type="button"
                  onClick={() => onRemoveExisting(f.url)}
                  className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <ul className={`mt-${existingFiles.length > 0 ? '2' : '3'} space-y-2`}>
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-3 bg-gray-50 border border-cpecb-border rounded-lg px-3 py-2">
              <FileIcon name={f.name} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-navy-900 font-medium truncate">{f.name}</p>
                <p className="text-xs text-gray-400">{formatBytes(f.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => removeFile(i)}
                className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
