// Where to get the app. The store buttons, the /download page and the
// structured data in BaseLayout all read these, so a store link changes in one place.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/hey-bible/id6474075530';
export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.workingdevshero.heybible';
export const WEB_APP_URL = 'https://heybible.app';

export type Store = 'ios' | 'android' | null;

/**
 * Which store a visitor's device uses, from its user agent. iPadOS 13 and later
 * reports itself as a Mac, so a Mac with a touch screen counts as an iPad.
 */
export function storeFor(userAgent: string, maxTouchPoints = 0): Store {
  if (/android/i.test(userAgent)) return 'android';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  return null;
}
