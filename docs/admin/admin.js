'use strict';
const $ = s => document.querySelector(s);
function show() {
  const open = !!readLink()?.key;
  $('#gate').hidden = open; $('#hub').hidden = !open; if (!open) $('#gate input').focus();
}
function say(text) { const p = $('#say'); p.textContent = text; p.hidden = !text; }
$('#gate').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; say('');
  try { if (!writeStore(LINK, await signIn(f.p.value, readLink()))) throw Error('This browser does not allow the site to remember you. Allow site data and try again.'); f.reset(); show(); }
  catch (err) { say(err.message); }
  b.disabled = false;
});
$('#out').addEventListener('click', () => {
  if (readLink()?.dirty) return say('The latest venue changes on this browser are not saved yet. Open the venue designer and let them save first.');
  for (const k of [LINK, BASE, STORE]) writeStore(k, null); say(''); show();
});
addEventListener('storage', show); addEventListener('pageshow', show);
show();
{ // the password may have been changed since this browser signed in
  const l = readLink();
  if (l?.key) request(l, 'watch', { rev: l.rev, wait: 0 }).catch(err => { const now = readLink(); if (err.code === 'key' && now?.key === l.key) { writeStore(LINK, { ...now, key: null }); show(); say(err.message); } });
}
