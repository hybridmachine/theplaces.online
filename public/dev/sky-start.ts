import {required} from '../../shared/guards.ts';
// The HTML keeps its startup instructions if the source file is opened directly.
const message = required(document.getElementById('startup-message'), 'startup message');
message.hidden = true;
try {
  await import('./sky-study.ts');
} catch (error) {
  message.hidden = false;
  message.textContent = 'The preview could not load. Check that the local server is running, then reload this page.';
  throw error;
}
