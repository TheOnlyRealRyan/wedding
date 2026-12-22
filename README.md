# Wedding website

Site for Micaela and Ryan's wedding on 25 September 2027.
Live at https://ryanandmicaela.co.za/ (the old theonlyrealryan.github.io/wedding address forwards there)

Plain HTML, CSS and JavaScript with no build step. GitHub Pages serves the `docs` folder, so any push to `main` goes live within a few minutes.

Run `python3 tools/stamp.py` before every push, so returning visitors get the new styles and script straight away.

## Common changes

| Change | Where |
| --- | --- |
| Times of the day | `docs/index.html`, the list under "The day". The lake scene reads its times from that list |
| Venue, travel and accommodation text | `docs/index.html` |
| PDF guide | Made from the `.guide` block at the end of `docs/index.html`, which copies in the times and directions. After changing any details, run `python3 tools/make_pdf.py` and push the new PDF |
| Gift registry | The Yuppiechef link appears twice in `docs/index.html`: the Registry section and the PDF block |
| Maid of honour's number | `data-n` in `docs/index.html`: the digits reversed, then base64. This keeps bots away but is not secret |
| RSVP deadline | Shown in the RSVP section and on the PDF block, both in `docs/index.html`. Nothing closes automatically |
| RSVP questions | The form in `docs/index.html` posts to a Google Form. Each `entry.…` name matches a question there, so change both together |
| Calendar entry | `docs/calendar.ics` and the Google Calendar link in `docs/index.html` |
| Web address | `docs/CNAME` and the repo's Pages settings. The domain is registered at GoDaddy: four A records and `www` point to GitHub Pages, plus a TXT record that proves ownership. The address also appears in `docs/index.html` (link preview, calendar link, PDF block and QR code) and `docs/calendar.ics` |
| Colours | `docs/style.css`, the variables in `:root` |
| Redraw the flowers | Edit `tools/bouquet.py`, then run `python3 tools/export.py` |

This repository and the site are public. Keep guest names, personal phone numbers, email addresses and costs out of both. The phone number shown is the one the venue publishes. The page asks search engines not to index it, but anyone with the link can open it.

RSVP answers go to a private Google Sheet, never to this repository. To close RSVPs, stop accepting responses in the Google Form and remove the form from the page.

Fonts are Gloock and Hanken Grotesk, under the SIL Open Font License (licences in `docs/assets/fonts`).
