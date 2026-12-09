import { createKeyValueStore } from '@/lib/browser/keyValueStore';

/** The background images of the layout editor, kept per layout in the browser. They never reach the server. */
export const backgroundImageStore = createKeyValueStore<Blob>('swim-timer', 'background-images');
