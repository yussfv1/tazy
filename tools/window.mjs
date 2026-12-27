// Открывает приложение отдельным окном, без вкладок и адресной строки. Так умеют Chrome и Edge.
// Если их нет, открываем обычную вкладку в браузере, который стоит по умолчанию.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

/** Где на разных системах лежат Chrome и Edge. */
export function placesOf(system, env) {
  if (system === 'darwin')
    return ['/Applications', `${env.HOME}/Applications`].flatMap(folder => ['Google Chrome', 'Microsoft Edge'].map(
      name => `${folder}/${name}.app/Contents/MacOS/${name}`));
  if (system === 'win32') {
    return [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean)
      .flatMap(folder => ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe'].map(
        path => `${folder}\\${path}`));
  }
  return ['google-chrome', 'microsoft-edge', 'chromium', 'chromium-browser'].map(name => `/usr/bin/${name}`);
}

/** Какой командой открыть адрес: [программа, ...ключи] */
export function commandFor(address, system = process.platform, env = process.env, exists = existsSync) {
  const browser = placesOf(system, env).find(exists);
  if (browser) return [browser, `--app=${address}`, '--window-size=1360,860'];
  return { darwin: ['open', address], win32: ['cmd', '/c', 'start', '', address] }[system] ?? ['xdg-open', address];
}

export function openWindow(address) {
  const [program, ...keys] = commandFor(address);
  // окно живёт само по себе и не закроется вместе с сервером
  const child = spawn(program, keys, { detached: true, stdio: 'ignore' });
  child.on('error', () => console.log(`Окно не открылось само. Откройте в браузере: ${address}`));
  child.unref();
}
