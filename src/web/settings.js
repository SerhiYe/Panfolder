// Start-up of the settings window's page.

import { load } from './model/settings.js';
import { showSettings } from './ui/settings-page.js';
import { stayOnThisPage } from './ui/stay-on-page.js';

stayOnThisPage();
await load();
showSettings(document.body);
