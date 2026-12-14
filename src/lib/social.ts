// Where Hey Bible posts. The footer on every page, the /about row, the footer of
// every blog post and the homepage's structured data (`sameAs`) all read this
// list, so a profile is added or changed in one place.
export type SocialNetwork = 'youtube' | 'tiktok' | 'threads' | 'instagram' | 'facebook' | 'x' | 'spotify';

export interface SocialProfile {
  network: SocialNetwork;
  /** The network's name, as a visitor would say it. */
  label: string;
  url: string;
}

export const SOCIAL_PROFILES: readonly SocialProfile[] = [
  { network: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@heybibleapp' },
  { network: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@heybibleapp' },
  { network: 'threads', label: 'Threads', url: 'https://www.threads.com/@heybibleapp' },
  { network: 'instagram', label: 'Instagram', url: 'https://instagram.com/heybibleapp' },
  { network: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/heybibleapp/' },
  { network: 'x', label: 'X', url: 'https://x.com/heybibleapp' },
  { network: 'spotify', label: 'Spotify', url: 'https://open.spotify.com/show/6JgfHjRJOmbDLK0gIszuHn' },
];

/** The source code. Not a place we post, so only /about links it. */
export const GITHUB_URL = 'https://github.com/hey-bible';
