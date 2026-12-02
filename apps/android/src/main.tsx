import { createRoot } from 'react-dom/client';
import { createMobileService } from '@cash-sloth/application';
import { MobileApp } from './mobile-app.js';
import { createNativeStore } from './platform/native-store.js';
import { SystemBars, SystemBarType, SystemBarsStyle } from '@capacitor/core';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
async function start() {
  try {
    const store = createNativeStore();
    await SystemBars.setStyle({
      style: SystemBarsStyle.Light,
      bar: SystemBarType.NavigationBar,
    });
    const api = createMobileService(store, {
      newId: () => crypto.randomUUID(),
      now: () => new Date().toISOString(),
    });
    root.render(<MobileApp api={api} />);
  } catch (error) {
    root.render(
      <main className="startup">
        <img src="./icon.png" alt="" />
        <h1>Cash Sloth</h1>
        <p role="alert">
          {error instanceof Error ? error.message : 'Start fehlgeschlagen.'}
        </p>
        <p>Cash Sloth V3 · Faultir Softworks</p>
      </main>,
    );
  }
}
void start();
