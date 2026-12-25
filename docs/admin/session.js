/* The password sign-in, shared by the admin page and the venue designer: signing in on one opens both. */
'use strict';
const SHEET = 'https://script.google.com/macros/s/AKfycby6bvaywL8pT8L_YkYAC4HOYzb89JVRCxyAjZYyN_bMNEcnrJSQK3wcGAxuMgQoSD-K/exec'; // answers only to the password
const STORE = 'venue-designer', LINK = 'venue-designer-link', BASE = 'venue-designer-base'; // BASE: the shared plan as this device last saw it
const readStore = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeStore = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const readLink = () => { const l = readStore(LINK); return l?.url === SHEET ? l : null; }; // {url, key, rev, dirty}
const REFUSED = { key: 'The password was changed.', password: 'That is not the password.', wait: 'Too many wrong tries. Wait ten minutes and try again.', 'no password': 'No password has been set yet.' };
async function request(l, action, more = {}, signal) {
  const body = JSON.stringify({ key: l.key, action, ...more });
  let r; try { r = await fetch(l.url, { method: 'POST', body, credentials: 'omit', keepalive: action === 'save' && body.length < 20000, signal }); r = await r.json(); }
  catch { throw Error('The sheet is not answering. Check your internet connection and try again.'); }
  if (r.error) throw Object.assign(Error(REFUSED[r.error] || 'The sheet reported a problem: ' + r.error), { code: r.error });
  return r;
}
async function signIn(password, old) {
  const { key } = await request({ url: SHEET }, 'login', { password });
  if (!old) writeStore(BASE, null);
  return old ? { ...old, key } : { url: SHEET, key, rev: -1, dirty: false };
}
