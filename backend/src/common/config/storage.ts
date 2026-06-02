import { supabase } from './supabase';

const RESUME_BUCKET = process.env.SUPABASE_RESUME_BUCKET || 'resumes';

/** Upload a candidate resume (or any file) to Supabase Storage (spec F5). */
export const uploadFile = async (
  bucket: string,
  path: string,
  file: Buffer | Blob | ArrayBuffer,
  contentType?: string,
) => {
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file as any, { contentType, upsert: true });
  if (error) throw error;
  return data;
};

export const uploadResume = (path: string, file: Buffer | Blob, contentType = 'application/pdf') =>
  uploadFile(RESUME_BUCKET, path, file, contentType);

/** Time-limited signed URL for private files. */
export const getSignedUrl = async (bucket: string, path: string, expiresIn = 3600) => {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
};
