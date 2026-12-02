// defined in vite.config.ts
declare const __TEAM__: Record<string, string>;
declare const __STAGING__: boolean;
declare const __VERSION__: string;

// not in the DOM types yet, see https://developer.mozilla.org/en-US/docs/Web/API/BeforeInstallPromptEvent
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}
