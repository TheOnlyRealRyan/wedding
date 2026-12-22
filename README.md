# Wedding website

Site for Micaela and Ryan's wedding on 25 September 2027.
Live at https://theonlyrealryan.github.io/wedding/

Plain HTML, CSS and JavaScript with no build step. GitHub Pages serves the `docs` folder, so any push to `main` goes live within a few minutes.

## Common changes

| Change | Where |
| --- | --- |
| Times of the day | `docs/index.html`, the list under "The day" |
| Venue, travel and accommodation text | `docs/index.html` |
| Open RSVPs | `docs/site.js`: paste the form link into `RSVP_URL` |
| Calendar entry | `docs/calendar.ics` and the Google Calendar link in `docs/index.html` |
| Colours | `docs/style.css`, the variables in `:root` |
| Redraw the flowers | `tools/bouquet.py` writes an SVG; export it to `docs/assets/bouquet.webp` |

This repository and the site are public. Keep guest names, phone numbers, email addresses and costs out of both. The page asks search engines not to index it, but anyone with the link can open it.

Fonts are Gloock and Alegreya Sans, under the SIL Open Font License (licences in `docs/assets/fonts`).
