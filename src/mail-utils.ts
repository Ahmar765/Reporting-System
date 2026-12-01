export function mailFileSize(bytes: number) { return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
export async function mailAttachments(files: File[]) {
  if (files.length > 10 || files.reduce((sum, file) => sum + file.size, 0) > 5 * 1024 * 1024) throw new Error('Choose up to 10 attachments, totalling 5 MB or less.');
  return Promise.all(files.map(async file => {
    const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { filename: file.name, mimeType: file.type || 'application/octet-stream', content: btoa(binary) };
  }));
}
