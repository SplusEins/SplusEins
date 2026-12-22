import { defineStore } from 'pinia';
import { errorCode } from '../lib/api';

export const useAppStore = defineStore('app', {
  state: () => ({
    /**
     * Error messages which are not shown yet, App.vue takes them out to show them.
     */
    errorQueue: [] as string[],
    /* other messages, e.g. about the new semester */
    messageQueue: [] as string[],
    /* the last change that can be undone, e.g. a hidden course */
    undoable: undefined as { text: string; undo: () => void } | undefined,
  }),
  actions: {
    enqueueError(message: string) {
      this.errorQueue.push(message);
    },
    enqueueMessage(message: string) {
      this.messageQueue.push(message);
    },
    /**
     * @param what e.g. 'Mensaplan'
     * @param error thrown by apiGet
     */
    reportLoadError(what: string, error: unknown) {
      this.enqueueError(
        `${what} konnte nicht geladen werden (${errorCode(error)}).`,
      );
      console.error(
        `could not load ${what}`,
        error instanceof Error ? error.message : error,
      );
    },
  },
});
