import { render } from 'preact';
import './fonts.css';
import './styles.css';
import { App } from './App.jsx';
import { app, go, init, setToast } from './app.js';
import { installErrorHandlers } from './kiosk/errors.js';
import { installIdle } from './kiosk/idle.js';
import { installUpdates } from './kiosk/updates.js';
import { installEmergency } from './kiosk/emergency.js';
import { installBarcodeScanner } from './kiosk/scanner.js';
import { Insecure, missingSecureFeatures } from './screens/Insecure.jsx';

if (missingSecureFeatures()) {
  // http://indirizzo:porta: niente cache offline né service worker, si spiega cosa fare
  render(<Insecure />, document.getElementById('app'));
} else {
  installErrorHandlers();
  render(<App />, document.getElementById('app'));
  init().then(() => {
    installEmergency();
    installIdle();
    installUpdates();
    installBarcodeScanner({ getState: app.get, navigate: go, notify: setToast });
  });
}
