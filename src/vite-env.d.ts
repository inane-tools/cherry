/// <reference types="vite/client" />

/** Build stamp injected by vite.config.ts (`git rev · UTC time`). */
declare const __CHERRY_BUILD__: string;

/** App version injected by vite.config.ts from package.json. */
declare const __APP_VERSION__: string;

/** Build number injected by vite.config.ts: the CI run number, or the git short hash locally. */
declare const __CHERRY_BUILD_NUMBER__: string;
