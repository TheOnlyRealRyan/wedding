# Wedding website

Site for Micaela and Ryan's wedding on 25 September 2027.
Live at https://ryanandmicaela.co.za/ (the old theonlyrealryan.github.io/wedding address forwards there)

Plain HTML, CSS and JavaScript with no build step. GitHub Pages serves the `docs` folder, so any push to `main` goes live within a few minutes.

Run `python3 tools/stamp.py` before every push, so returning visitors get the new styles and script straight away.

## Common changes

| Change | Where |
| --- | --- |
| Times of the day | `docs/index.html`, the list under "The day". The lake scene reads its times from that list |
| Venue text | `docs/index.html` |
| PDF guide | Made from the `.guide` blocks at the end of `docs/index.html`, which copies in the times and the gate directions. After changing any details, run `python3 tools/make_pdf.py` and push the new PDF |
| Gift registry | The Yuppiechef link appears twice in `docs/index.html`: the Registry section and the PDF block |
| Maid of honour's number | `data-n` in `docs/index.html`: the digits reversed, then base64. This keeps bots away but is not secret |
| RSVP deadline | Three places: the text in the RSVP section and PDF block of `docs/index.html`, `RSVP_CLOSES` in `docs/site.js`, and the closing date in the Google Form (Published, then Accepting responses) |
| After the wedding | The page changes by itself at midnight on the day. Put the photo link in `PHOTOS` at the top of `docs/site.js` and a button appears |
| See a later version of the page | Add a date to the address, such as `?on=2027-08-02` or `?on=2027-10-01` |
| Link preview picture | `python3 tools/share.py` |
| RSVP questions | The form in `docs/index.html` posts to a Google Form. Each `entry.…` name matches a question there, so change both together |
| Calendar entry | `docs/calendar.ics` and the Google Calendar link in `docs/index.html` |
| Web address | `docs/CNAME` and the repo's Pages settings. The domain is registered at GoDaddy: four A records and `www` point to GitHub Pages, plus a TXT record that proves ownership. The address also appears in `docs/index.html` (link preview, calendar link, PDF block and QR code) and `docs/calendar.ics` |
| Venue designer | `docs/venueDesigner/`, a seating and floor plan tool for us at `/venueDesigner/`. Reached from the Admin page. See below |
| Admin page | `docs/admin/`, linked from the guest site's footer and locked with the admin password. Signing in there also opens the venue designer |
| Colours | `docs/style.css`, the variables in `:root` |
| Redraw the flowers | Edit `tools/bouquet.py`, then run `python3 tools/export.py` |

This repository and the site are public. Keep guest names, personal phone numbers, email addresses and costs out of both. The phone number shown is the one the venue publishes. The page asks search engines not to index it, but anyone with the link can open it.

RSVP answers go to a private Google Sheet, never to this repository. RSVPs close by themselves at the end of 31 July 2027.

## Venue designer

`/venueDesigner/` is where we plan the room and seat guests. The page is public but holds no names: opened by anyone else, it is an empty planner. There is one plan, kept in our private sheet with the names. Each browser asks for our admin password once and then stays in step, so nobody has a separate copy.

The sheet answers through `tools/venue-designer.gs`, installed in the sheet itself (Extensions, then Apps Script): run `test` there once, then deploy it as a web app that runs as you, with access for anyone. Its address is `SHEET` in `docs/admin/session.js`, which is fine to publish because the script answers only to the password. The password is set in the planner's File menu. After changing the script, use Manage deployments and a new version, so the address stays the same. Install the script before pushing a planner change that needs it. Never commit the password or key.

Changes reach other open browsers in about a second and a half. Each browser keeps one `watch` request open, and the script answers it as soon as someone saves. `announce_` puts the new plan in the script's cache before the slower write to the sheet. The guest list is read again every 10 seconds.

The script reads the "Guest List" tab and writes only to two tabs of its own, "Seating plan" and "Venue designer data".

Fonts are Gloock and Hanken Grotesk, under the SIL Open Font License (licences in `docs/assets/fonts`).
