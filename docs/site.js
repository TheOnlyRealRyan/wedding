"use strict";
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement, still = { get matches() { return root.classList.contains("still"); } };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---- Which version of the page to show ----
     "open" until the RSVP deadline, "closed" from 1 August, "done" from midnight after the wedding.
     Anything in index.html with a data-in list shows only in those versions.
     To see another version, add a date to the address: ryanandmicaela.co.za/?on=2027-08-02 */
  const PHOTOS = "";                                        // after the wedding: put the link to the photos between the quotes
  const RSVP_CLOSES = Date.UTC(2027, 6, 31, 22, 0, 0), WEDDING_ENDS = Date.UTC(2027, 8, 25, 22, 0, 0);
  const preview = Date.parse((new URLSearchParams(location.search).get("on") || "") + "T12:00:00+02:00"), shift = preview ? preview - Date.now() : 0;
  const clock = () => Date.now() + shift, phase = () => clock() >= WEDDING_ENDS ? "done" : clock() >= RSVP_CLOSES ? "closed" : "open";
  const showPhase = () => $$("[data-in]").forEach(el => { el.hidden = !el.dataset.in.split(" ").includes(phase()); });
  if (PHOTOS) $$(".photos").forEach(a => { a.href = PHOTOS; a.hidden = false; });
  showPhase();

  /* ---- Live countdown to the ceremony: 16:00 South African time ---- */
  const START = Date.UTC(2027, 8, 25, 14, 0, 0), count = $("#count"), units = ["day", "hr", "min", "sec"];
  const boxes = units.map(() => { const s = document.createElement("span"); s.append(document.createElement("b"), document.createElement("em")); s.lastChild.style.fontStyle = "normal"; return s; });
  count.append(...boxes);
  (function tick() {
    const left = Math.ceil((START - clock()) / 1000);
    if (left <= 0) { count.textContent = "It is happening now"; return; }
    [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60].forEach((v, n) => {
      const num = boxes[n].firstChild, text = n > 1 ? String(v).padStart(2, "0") : String(v);
      if (num.childElementCount !== text.length) num.replaceChildren(...[...text].map(() => document.createElement("i")));
      [...text].forEach((c, m) => {
        const d = num.children[m]; if (d.textContent === c) return;
        const first = !d.textContent; d.textContent = c;
        if (!first && !still.matches) d.animate([{ transform: "translateY(-.16em)", opacity: .25 }, { transform: "none", opacity: 1 }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
      });
      boxes[n].lastChild.textContent = units[n] + (v === 1 ? "" : "s");
    });
    setTimeout(tick, 1000 - Date.now() % 1000 + 5);
  })();

  /* ---- Navigation: the pill slides to the section on screen ---- */
  const nav = $(".nav"), links = $$(".nav a").filter(a => a.offsetWidth), targets = links.map(a => $(a.hash));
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
    [15.75, "#fae3e6", "#f9dedc", "#d6a1a7", "#a26d69", "#f1c9ce", "#fffcf8"],
    [16.5,  "#f8d3d6", "#fce4d8", "#cf959c", "#98625f", "#f0c3c6", "#fff6ec"],
    [17.0,  "#f4b9c4", "#fcdbca", "#c28390", "#8a5354", "#ecb3ba", "#ffefdc"],
    [17.4,  "#ee9fb2", "#fbd2bd", "#b56f80", "#7a4348", "#e7a3ae", "#ffe9cf"],
    [17.7,  "#d3728e", "#f8bca9", "#9f5871", "#67363d", "#d68799", "#ffdfc2"],
    [18.0,  "#b2466a", "#f2a598", "#87405a", "#532a33", "#c46a80", "#ffd2b8"],
    [18.25, "#98385c", "#e58c8c", "#733450", "#47222c", "#aa526c", "#ffc4aa"],
    [18.6,  "#7a2a4e", "#cf6a7c", "#5c2742", "#3a1a24", "#8b3a57", "#ffb59f"],
    [19.2,  "#4b1c36", "#8d4459", "#452035", "#29121b", "#5c283f", "#ffb59f"],
    [20.0,  "#27121f", "#5a2a40", "#33172a", "#1c0c14", "#3a1a2c", "#ffb59f"]
  ].map(k => [k[0], ...k.slice(1).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))]);
  const sky = $(".sky"), steps = $$(".steps li"), list = $(".steps");
  const hours = steps.map(li => { const [h, m] = $("time", li).dateTime.split(":"); return +h + m / 60; });
  const names = steps.map(li => $("b", li).textContent);
  const digits = $$(".digits i"), title = $(".clock p"), sun = $("#sun"), glint = $(".glint"), stars = $("#stars"), lamps = $("#lamps");
  const paint = ["#sky-a", "#sky-b", "#far", "#near", "#lake"].map(s => $(s));
  let now = hours[0], goal = now, step = -1, raf = 0, last = 0, held = null, rest = 0;

  function draw(h) {
    let i = SKY.findIndex(k => k[0] >= h); if (i < 1) i = i < 0 ? SKY.length - 1 : 1;
    const a = SKY[i - 1], b = SKY[i], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const col = n => `rgb(${a[n].map((v, j) => Math.round(v + (b[n][j] - v) * t)).join()})`;
    paint.forEach((el, n) => el.setAttribute(n < 2 ? "stop-color" : "fill", col(n + 1)));
    const y = 338 - (SUNSET - h) * 58;                      // disc centre meets the horizon at sunset
    sun.setAttribute("cy", y.toFixed(2)); sun.setAttribute("fill", col(6));
    glint.setAttribute("fill", col(6)); glint.setAttribute("opacity", clamp((SUNSET + .45 - h) * 1.1, 0, .85).toFixed(2));
    stars.setAttribute("opacity", clamp((h - 18.7) / 1, 0, 1).toFixed(2));
    lamps.setAttribute("opacity", clamp((h - 17.3) / .6, 0, 1).toFixed(2));
    sky.classList.toggle("night", h > 17.72);
    const m = Math.round(h * 60), s = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    [...s].forEach((c, n) => { if (digits[n].textContent !== c) digits[n].textContent = c; });
  }
  // Hours to list position (0 is the first item) and back. The way back is a smooth curve,
  // so the sun never changes speed abruptly between two items.
  const last5 = hours.length - 1;
  const toIndex = h => { let i = 0; while (i < last5 - 1 && h > hours[i + 1]) i++; return i + clamp((h - hours[i]) / (hours[i + 1] - hours[i]), 0, 1); };
  const gaps = hours.slice(1).map((h, i) => h - hours[i]);
  const slope = hours.map((_, i) => i === 0 ? gaps[0] : i === last5 ? gaps[i - 1] : 2 * gaps[i - 1] * gaps[i] / (gaps[i - 1] + gaps[i]));
  function toHours(x) {
    const i = Math.min(last5 - 1, Math.floor(x)), t = x - i, u = 1 - t;
    return hours[i] * (1 + 2 * t) * u * u + slope[i] * t * u * u + hours[i + 1] * t * t * (3 - 2 * t) - slope[i + 1] * t * t * u;
  }
  function show(h) {
    now = h; draw(h);
    const x = toIndex(h), i = hours.findLastIndex(v => v <= h + .02), wide = innerWidth > 900;
    list.style.setProperty("--p", (x / (wide ? steps.length : last5)).toFixed(4));
    if (i === step) return;
    step = i; title.textContent = names[i];
    steps.forEach((li, n) => { li.classList.toggle("done", n <= i); n === i ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current"); });
  }
  // The sun eases towards its goal on every frame, wherever the scroll wheel has jumped to.
  function glide(ts) {
    const dt = Math.min(50, ts - last || 16); last = ts;
    const d = goal - now;
    if (Math.abs(d) < .002) { raf = 0; last = 0; return show(goal); }
    show(now + d * (1 - Math.exp(-dt / (held === null ? 130 : 380))));
    raf = requestAnimationFrame(glide);
  }
  function aim(h) {
    goal = clamp(h, hours[0], hours[last5]);
    if (still.matches) { cancelAnimationFrame(raf); raf = 0; goal = hours[Math.round(toIndex(goal))]; return show(goal); }
    if (!raf) raf = requestAnimationFrame(glide);
  }
  const stage = $(".stage"), pin = $(".pin");
  function followScroll() {
    if (still.matches) return;                              // with animations off, only a tap changes the scene
    if (held !== null) { if (Math.abs(scrollY - held) < 260) return; held = null; }
    let h;
    if (innerWidth > 900) {
      const top = stage.getBoundingClientRect().top, room = stage.offsetHeight - pin.offsetHeight, dock = parseFloat(getComputedStyle(pin).top) || 84;
      const from = Math.max(dock + 60, innerHeight * .42), to = room > 100 ? dock - room * .94 : -innerHeight * .25;
      h = hours[0] + (hours[last5] - hours[0]) * clamp((from - top) / (from - to), 0, 1);
    } else {
      const line = innerHeight * .66, tops = steps.map(li => li.getBoundingClientRect().top);
      let i = 0; while (i < last5 - 1 && tops[i + 1] < line) i++;
      h = toHours(i + clamp((line - tops[i]) / (tops[i + 1] - tops[i]), 0, 1));
    }
    aim(h);
    // When the scrolling stops close to an event, settle on its exact time.
    clearTimeout(rest);
    rest = setTimeout(() => { const near = hours.find(v => Math.abs(v - h) < .13); if (near && held === null) aim(near); }, 170);
  }
  steps.forEach((li, i) => $("button", li).addEventListener("click", () => { held = scrollY; clearTimeout(rest); aim(hours[i]); }));
  const measure = () => stage.style.setProperty("--pin", pin.offsetHeight + "px");

  let queued = false;
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; markNav(); followScroll(); }); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { measure(); step = -1; show(now); onScroll(); });
  document.fonts?.ready.then(() => { measure(); onScroll(); });
  measure(); show(still.matches ? hours[2] : now); onScroll();

  /* ---- Animation switch: the choice is remembered on this device ---- */
  const switches = $$(".switch input");
  switches.forEach(s => {
    s.checked = !still.matches;
    s.addEventListener("change", () => {
      const on = s.checked;
      try { localStorage.setItem("animations", on ? "on" : "off"); } catch {}
      // The day section changes height, so hold on to whatever the guest is looking at.
      const near = [on ? stage : pin, $("#venue"), $("#rsvp")].filter(e => e.offsetWidth && e.getBoundingClientRect().top < innerHeight * .5).pop(), y = near?.getBoundingClientRect().top;
      root.classList.toggle("still", !on); root.classList.toggle("motion", on);
      switches.forEach(o => { o.checked = on; });
      held = null; clearTimeout(rest);
      if (!on) aim(now);
      measure();
      if (near) scrollBy({ top: near.getBoundingClientRect().top - y, behavior: "instant" });
      onScroll();
    });
  });

  /* ---- Maid of honour's number: written into the page only when a guest asks, so bots cannot simply copy it ---- */
  $$(".ask button").forEach(b => b.addEventListener("click", e => {
    const box = e.target.parentElement, n = [...atob(box.dataset.n)].reverse().join("");
    const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
    box.replaceChildren(link("tel:+" + n, `+${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 7)} ${n.slice(7)}`), link("https://wa.me/" + n, "WhatsApp"));
    box.firstChild.focus();
  }));

  /* ---- Printed page: reuse the programme and the gate directions ---- */
  $("#g-day").append(...steps.map(li => {
    const tr = document.createElement("tr"), a = document.createElement("td"), b = document.createElement("td");
    a.textContent = $("time", li).textContent; b.append($("b", li).cloneNode(true), $("span", li).cloneNode(true)); tr.append(a, b); return tr;
  }));

  $("#g-steps").append(...$$("#gate-steps li").map(li => li.cloneNode(true)));

  /* ---- Calendar menus close when you click elsewhere or press Escape ---- */
  addEventListener("click", e => $$(".cal[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".cal a")) d.open = false; }));
  addEventListener("keydown", e => { if (e.key === "Escape") $$(".cal[open]").forEach(d => { d.open = false; $("summary", d).focus(); }); });

  /* ---- RSVP: posts to the Google Form named in the form's action ---- */
  const form = $("#rsvp-form"), card = $(".card"), thanks = $(".thanks"), err = $(".err"), send = $("button[type=submit]", form);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (phase() !== "open") { showPhase(); return; }          // the page was left open past the deadline
    const data = new FormData(form), name = data.get("entry.1543143767").trim(), yes = data.get("entry.1407346620") === "Yes";
    const nameBox = form.elements["entry.1543143767"];
    nameBox.setCustomValidity(name ? "" : "Please enter your name.");
    if (!form.reportValidity()) return;
    const bot = data.get("website"); data.delete("website");
    if (!yes) { data.set("entry.1453019575", ""); data.set("entry.766259440", ""); data.set("entry.539797856", ""); }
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
