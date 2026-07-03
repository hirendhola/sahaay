const MAX_BYTES = 20 * 1024 * 1024; // 20MB — Gemini inline data ceiling

export class FileTooLargeError extends Error {
  constructor(public bytes: number) {
    super(`File too large: ${bytes} bytes`);
    this.name = "FileTooLargeError";
  }
}

/**
 * Download a Slack private file. Slack returns an HTML login page unless the
 * bot token is sent as a Bearer header — so this is the ONLY correct way to
 * fetch file.url_private_download.
 */
export async function downloadSlackFile(url: string): Promise<Buffer> {
  const token = process.env.SLACK_BOT_TOKEN;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Slack file download failed: ${res.status} ${res.statusText}`);
  }
  const ab = await res.arrayBuffer();
  if (ab.byteLength > MAX_BYTES) {
    throw new FileTooLargeError(ab.byteLength);
  }
  return Buffer.from(ab);
}

/** Convert a buffer to base64 for Gemini inlineData. */
export function toBase64(buf: Buffer): string {
  return buf.toString("base64");
}
