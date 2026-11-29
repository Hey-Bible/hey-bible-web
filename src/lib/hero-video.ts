/**
 * Plays a blog post's looping hero video without costing anyone who can't see it.
 *
 * A post with a dark-mode picture has two pieces of hero media, one for each
 * colour mode, and the other is display:none. Each card on the blog index has
 * its own too. Every video uses preload="none", so it only downloads once it
 * is played here, and only the visible ones are played. People who ask for
 * reduced motion keep the poster, which is the loop's first frame.
 *
 * Safe to call as often as anything changes (the theme, the window size): a
 * video that is already in the right state is left alone.
 */
export interface HeroVideo {
  readonly offsetParent: Element | null;
  readonly paused: boolean;
  muted: boolean;
  play(): Promise<void>;
  pause(): void;
}

export function syncHeroVideos(videos: Iterable<HeroVideo>, reduceMotion: boolean): void {
  for (const video of videos) {
    // offsetParent is null for an element inside a display:none ancestor,
    // such as the night video while the page is in light mode.
    const visible = video.offsetParent !== null;
    if (visible && !reduceMotion) {
      // Autoplay is only allowed muted; set the property, not just the attribute.
      video.muted = true;
      // Rejects if the browser still blocks it (e.g. Low Power Mode); the poster stays.
      if (video.paused) video.play().catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
  }
}
