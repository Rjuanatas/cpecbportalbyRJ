/*
# Make the renewal-documents bucket private and constrain uploads

1. Storage changes
- `renewal-documents` bucket is switched from public to private, so object
  URLs can no longer be read without a signed, short-lived token. Access is
  now decided entirely by the existing object policies (owner folder, plus
  officers and admins).
- An explicit MIME allowlist is applied (JPEG, PNG, PDF) so the storage API
  rejects any other file type server-side instead of relying on the browser.
- A 5 MB per-object size limit is applied server-side, matching the limit the
  upload form displays.

2. Security notes
- Before this change, every uploaded government ID, signature image and
  payment receipt was retrievable by anyone who had (or guessed) its URL,
  with no authentication at all, because a public bucket bypasses row level
  security on the object route.
- Object-level policies are unchanged; they were already correctly scoped and
  now actually govern reads.
*/

UPDATE storage.buckets
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']
WHERE id = 'renewal-documents';
