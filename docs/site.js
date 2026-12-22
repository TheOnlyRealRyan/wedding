"use strict";
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---- Countdown, in South African time wherever the guest is ---- */
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());
  const days = Math.round((Date.UTC(2027, 8, 25) - Date.parse(today + "T00:00:00Z")) / 864e5);
  $("#count").textContent = days > 1 ? `${days} days to go` : days === 1 ? "It is tomorrow" : days === 0 ? "It is today" : "Thank you for celebrating with us";

  /* ---- Navigation: the pill slides to the section on screen ---- */
  const nav = $(".nav"), links = $$(".nav a"), targets = links.map(a => $(a.hash));
  function markNav() {
    let on = -1;
    targets.forEach((t, i) => { if (t.getBoundingClientRect().top < innerHeight * .45) on = i; });
    links.forEach((a, i) => { a.classList.toggle("on", i === on); i === on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); });
    nav.style.setProperty("--o", on < 0 ? 0 : 1);
    if (on >= 0) { nav.style.setProperty("--x", links[on].offsetLeft + "px"); nav.style.setProperty("--w", links[on].offsetWidth + "px"); }
  }

  /* ---- The day: the sun over the lake follows the programme ----
     Times come from the list in index.html, so editing the list updates the scene. */
  const SUNSET = 18.25;
  const SKY = [ // hour, sky top, sky bottom, far hills, near bank, lake, sun
    [15.0,  "#fbeef0", "#f7d9de", "#dba9ae", "#a9766f", "#f1cdd3", "#ffffff"],
    [16.5,  "#f8d3d6", "#fce4d8", "#cf959c", "#98625f", "#f0c3c6", "#fff6ec"],
    [17.4,  "#ee9fb2", "#fbd2bd", "#b56f80", "#7a4348", "#e7a3ae", "#ffe9cf"],
    [18.0,  "#b2466a", "#f2a598", "#87405a", "#532a33", "#c46a80", "#ffd2b8"],
    [18.6,  "#7a2a4e", "#cf6a7c", "#5c2742", "#3a1a24", "#8b3a57", "#ffb59f"],
    [20.0,  "#27121f", "#5a2a40", "#33172a", "#1c0c14", "#3a1a2c", "#ffb59f"]
  ].map(k => [k[0], ...k.slice(1).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))]);
  const sky = $(".sky"), steps = $$(".steps li"), list = $(".steps");
  const hours = steps.map(li => { const [h, m] = $("time", li).dateTime.split(":"); return +h + m / 60; });
  const names = steps.map(li => $("b", li).textContent);
  const digits = $$(".digits i"), title = $(".clock p"), sun = $("#sun"), glint = $(".glint"), stars = $("#stars"), lamps = $("#lamps");
  const paint = ["#sky-a", "#sky-b", "#far", "#near", "#lake"].map(s => $(s));
  let now = hours[0], step = -1, raf = 0, held = null;

  function draw(h) {
    let i = SKY.findIndex(k => k[0] >= h); if (i < 1) i = i < 0 ? SKY.length - 1 : 1;
    const a = SKY[i - 1], b = SKY[i], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const col = n => `rgb(${a[n].map((v, j) => Math.round(v + (b[n][j] - v) * t)).join()})`;
    paint.forEach((el, n) => el.setAttribute(n < 2 ? "stop-color" : "fill", col(n + 1)));
    const y = 338 - (SUNSET - h) * 82;                      // disc centre meets the horizon at sunset
    sun.setAttribute("cy", y.toFixed(1)); sun.setAttribute("fill", col(6));
    glint.setAttribute("fill", col(6)); glint.setAttribute("opacity", clamp((SUNSET + .45 - h) * 1.1, 0, .85).toFixed(2));
    stars.setAttribute("opacity", clamp((h - 18.7) / 1, 0, 1).toFixed(2));
    lamps.setAttribute("opacity", clamp((h - 17.3) / .6, 0, 1).toFixed(2));
    sky.classList.toggle("night", h > 17.72);
    const m = Math.round(h * 12) * 5, s = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    [...s].forEach((c, n) => { if (digits[n].textContent !== c) digits[n].textContent = c; });
  }
  function goTo(i) {
    if (i === step) return;
    step = i; title.textContent = names[i];
    steps.forEach((li, n) => { li.classList.toggle("done", n <= i); n === i ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current"); });
    list.style.setProperty("--p", innerWidth > 900 ? i / steps.length : i / (steps.length - 1));
    cancelAnimationFrame(raf);
    const from = now, to = hours[i], span = still.matches ? 0 : clamp(Math.abs(to - from) * 700, 700, 1900);
    if (!span) { now = to; return draw(to); }
    let t0; raf = requestAnimationFrame(function tick(ts) {
      t0 ??= ts; const t = clamp((ts - t0) / span, 0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      now = from + (to - from) * e; draw(now);
      if (t < 1) raf = requestAnimationFrame(tick);
    });
  }
  function followScroll() {
    if (held !== null) { if (Math.abs(scrollY - held) < 260) return; held = null; }
    let i;
    if (innerWidth > 900) i = Math.round(clamp((innerHeight * .72 - sky.getBoundingClientRect().top) / (innerHeight * .78), 0, 1) * (steps.length - 1));
    else i = clamp(steps.filter(li => li.getBoundingClientRect().top < innerHeight * .66).length - 1, 0, steps.length - 1);
    goTo(i);
  }
  steps.forEach((li, i) => $("button", li).addEventListener("click", () => { held = scrollY; goTo(i); }));

  let queued = false;
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; markNav(); followScroll(); }); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { step = -1; onScroll(); });
  document.fonts?.ready.then(onScroll);
  draw(now); onScroll();

  /* ---- Calendar menus close when you click elsewhere or press Escape ---- */
  addEventListener("click", e => $$(".cal[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".cal a")) d.open = false; }));
  addEventListener("keydown", e => { if (e.key === "Escape") $$(".cal[open]").forEach(d => { d.open = false; $("summary", d).focus(); }); });

  /* ---- RSVP: posts to the Google Form named in the form's action ---- */
  const form = $("#rsvp-form"), card = $(".card"), thanks = $(".thanks"), err = $(".err"), send = $("button[type=submit]", form);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const data = new FormData(form), name = data.get("entry.1543143767").trim(), yes = data.get("entry.1407346620") === "Yes";
    const nameBox = form.elements["entry.1543143767"];
    nameBox.setCustomValidity(name ? "" : "Please enter your name.");
    if (!form.reportValidity()) return;
    const bot = data.get("website"); data.delete("website");
    if (!yes) { data.set("entry.1453019575", ""); data.set("entry.766259440", ""); }
    err.hidden = true; send.disabled = true; send.textContent = "Sending";
    try {
      // Google does not let other sites read its reply, so only a failed connection can be detected here.
      if (!bot) await fetch(form.action, { method: "POST", mode: "no-cors", body: new URLSearchParams(data), signal: AbortSignal.timeout(15000) });
      $("h3", thanks).textContent = yes ? `See you there, ${name.split(/\s+/)[0]}` : `Thank you, ${name.split(/\s+/)[0]}`;
      $("p", thanks).textContent = yes ? "Your RSVP is sent. Put the day in your calendar so nothing else lands on it." : "Your RSVP is sent. We will miss you on the day.";
      $(".cal", thanks).hidden = !yes;
      thanks.hidden = false; card.classList.add("sent"); $("h3", thanks).focus({ preventScroll: true });
      card.scrollIntoView({ block: "center", behavior: still.matches ? "auto" : "smooth" });
      if (yes) petals();
    } catch { err.hidden = false; }
    send.disabled = false; send.textContent = "Send RSVP";
  });
  form.addEventListener("input", e => e.target.setCustomValidity?.(""));
  $("#again").addEventListener("click", () => { form.reset(); thanks.hidden = true; card.classList.remove("sent"); $("input", form).focus(); });

  function petals() {
    if (still.matches) return;
    const colours = ["#f7d9de", "#f0a9b9", "#ffffff", "#cf5f80"];
    for (let i = 0; i < 34; i++) {
      const p = document.createElement("i"), r = Math.random; p.className = "petal"; p.style.left = r() * 100 + "vw"; p.style.background = colours[i % 4];
      document.body.append(p);
      const drift = (r() - .5) * 240, turn = (r() - .5) * 900, size = .6 + r() * .8;
      p.animate([
        { transform: `translate(0,0) rotate(0) scale(${size})` },
        { transform: `translate(${drift}px,55vh) rotate(${turn * .5}deg) rotateX(150deg) scale(${size})` },
        { transform: `translate(${drift * .3}px,112vh) rotate(${turn}deg) rotateX(320deg) scale(${size})` }
      ], { duration: 3800 + r() * 2600, delay: r() * 900, easing: "cubic-bezier(.3,.1,.6,.9)", fill: "backwards" }).onfinish = () => p.remove();
    }
  }
}
