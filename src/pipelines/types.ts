/** Minimal shape of a Slack file object we rely on. */
export interface SlackFile {
  id: string;
  mimetype: string;
  filetype?: string;
  name?: string;
  size?: number;
  url_private?: string;
  url_private_download?: string;
}
