/**
 * Headless Firefox driven over WebDriver BiDi with Node's own WebSocket, so a script needs no npm
 * dependency for it: start it with a throwaway profile, send it commands, close it.
 * scripts/shots.mjs and promo/build.mjs use it.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const REAL_LIMIT_MS = 180_000; // real time to wait for any one command before giving up
const FIREFOX_START_MS = 30_000;

/** A WebDriver BiDi connection: send a command, get its result. */
export class Bidi {
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((ok, fail) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', () => fail(new Error(`could not connect to Firefox at ${url}`)), { once: true });
    });
    return new Bidi(ws);
  }

  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.waiting = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (msg) => {
      const m = JSON.parse(msg.data);
      if (m.type === 'event') return this.listeners.get(m.method)?.(m.params);
      const w = this.waiting.get(m.id);
      if (!w) return;
      this.waiting.delete(m.id);
      if (m.type === 'success') w.ok(m.result);
      else w.fail(new Error(`${w.method}: ${m.error}: ${m.message}`));
    });
    ws.addEventListener('close', () => {
      for (const w of this.waiting.values()) w.fail(new Error(`${w.method}: Firefox closed the connection`));
      this.waiting.clear();
    });
  }

  send(method, params = {}, limitMs = REAL_LIMIT_MS) {
    const id = this.nextId++;
    return new Promise((ok, fail) => {
      this.ws.send(JSON.stringify({ id, method, params })); // a closed socket throws here, and the promise fails
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        fail(new Error(`${method}: no answer in ${limitMs / 1000} s`));
      }, limitMs);
      const done = (f) => (x) => {
        clearTimeout(timer);
        f(x);
      };
      this.waiting.set(id, { method, ok: done(ok), fail: done(fail) });
    });
  }

  on(event, fn) {
    this.listeners.set(event, fn);
  }
}

/** Plain prefs for a throwaway profile: no first-run pages, updates or telemetry. */
const PREFS = [
  ['browser.shell.checkDefaultBrowser', false],
  ['browser.aboutwelcome.enabled', false],
  ['browser.startup.page', 0],
  ['app.update.disabledForTesting', true],
  ['datareporting.policy.dataSubmissionEnabled', false],
  ['toolkit.telemetry.reportingpolicy.firstRun', false],
  // Fingerprinting protection adds noise to what a page reads back from its canvas: off, so a page
  // that draws a picture and hands it back (promo/render) gives the same picture every time.
  ['privacy.baselineFingerprintingProtection', false],
  ['privacy.fingerprintingProtection', false],
];

/**
 * Headless Firefox with a throwaway HOME and profile in `dir`, listening for WebDriver BiDi on a
 * port it picks. MOZ_DISABLE_CONTENT_SANDBOX: Firefox's own sandbox can't start inside Claude
 * Code's (it needs user namespaces), and the page is this checkout's dev server.
 */
export async function startFirefox(dir) {
  const profile = join(dir, 'profile');
  await mkdir(profile);
  await writeFile(join(profile, 'user.js'), PREFS.map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${v});\n`).join(''));
  const firefox = spawn(
    process.env.FIREFOX ?? 'firefox',
    ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0'],
    {
      env: { ...process.env, HOME: dir, MOZ_DISABLE_CONTENT_SANDBOX: '1', MOZ_CRASHREPORTER_DISABLE: '1' },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  let said = ''; // the last of what Firefox wrote, for an error message
  const url = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`Firefox did not start in ${FIREFOX_START_MS / 1000} s:\n${said}`)), FIREFOX_START_MS);
    firefox.stderr.on('data', (chunk) => {
      said = (said + chunk).slice(-4000);
      const m = said.match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        ok(m[1]);
      }
    });
    firefox.on('error', (err) => {
      clearTimeout(timer);
      fail(new Error(`could not run Firefox (${err.message}); set FIREFOX to its path`));
    });
    firefox.on('exit', (code) => {
      clearTimeout(timer);
      fail(new Error(`Firefox exited (${code}) before it listened:\n${said}`));
    });
  });
  return { firefox, url };
}

/** Close Firefox, and kill it if it hasn't gone in a few seconds. */
export async function stopFirefox(firefox, bidi) {
  if (firefox.exitCode !== null || firefox.signalCode !== null) return;
  const gone = new Promise((r) => firefox.once('exit', r));
  await bidi?.send('browser.close', {}, 5000).catch(() => {});
  const timer = setTimeout(() => firefox.kill('SIGKILL'), 5000);
  await gone;
  clearTimeout(timer);
}
