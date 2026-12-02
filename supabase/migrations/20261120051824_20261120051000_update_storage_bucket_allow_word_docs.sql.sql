/*
# Update storage bucket to allow Word documents

## Purpose
The renewal-documents storage bucket currently only allows JPEG, PNG, and PDF.
First-time certification applicants need to upload Word documents (.doc, .docx)
for several requirement sections.

## Changes
- Updates the allowed_mime_types on the renewal-documents bucket to include:
  - application/msword (for .doc files)
  - application/vnd.openxmlformats-officedocument.wordprocessingml.document (for .docx files)
- All existing MIME types are retained.

## Important notes
- This is additive — no existing file types are removed.
- The bucket remains private (public = false).
*/

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]
WHERE id = 'renewal-documents';
