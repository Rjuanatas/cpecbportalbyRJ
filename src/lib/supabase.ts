import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const DOCUMENTS_BUCKET = 'renewal-documents';

/**
 * Accepts either a bare storage object path or a legacy public URL and returns
 * the object path inside the documents bucket.
 */
export function documentStoragePath(value: string): string {
  if (!value) return '';
  const marker = `/${DOCUMENTS_BUCKET}/`;
  const idx = value.indexOf(marker);
  if (value.startsWith('http') && idx !== -1) {
    return decodeURIComponent(value.slice(idx + marker.length));
  }
  return value.replace(/^\/+/, '');
}

/**
 * Mints a short-lived signed URL for a stored document. The bucket is private,
 * so this is the only way to view an uploaded file, and the link only works for
 * callers whose session is allowed to read that object.
 */
export async function getSignedDocumentUrl(value: string, expiresIn = 900): Promise<string> {
  const path = documentStoragePath(value);
  if (!path) return '';
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(path, expiresIn);
  if (error || !data) return '';
  return data.signedUrl;
}

/**
 * Replaces the stored file reference on each document row with a freshly signed
 * URL so existing views can keep rendering `file_url` directly.
 */
export async function withSignedDocumentUrls<T extends { file_url: string }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (row) => ({ ...row, file_url: await getSignedDocumentUrl(row.file_url) }))
  );
}
