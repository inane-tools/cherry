// UI font: Onest for Latin/Cyrillic, M PLUS 2 for Japanese, Pretendard for
// Korean and Noto Sans SC for the Chinese characters the others lack. Every
// face is unicode-range sliced, so a CJK slice loads only when a title
// actually needs those characters.
import '@fontsource-variable/onest';
import '@fontsource-variable/m-plus-2';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource-variable/noto-sans-sc';
import './lib/ui/icons.css';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { restoreStartupAppearance } from './lib/app/services/theme';

restoreStartupAppearance();
const app = mount(App, { target: document.getElementById('app')! });

export default app;
