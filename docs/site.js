// When the RSVP form exists, paste its link between the quotes and push. The RSVP button then appears.
const RSVP_URL = "";

{
  // Days until the wedding, counted in South African time wherever the guest is.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());
  const days = Math.round((Date.UTC(2027, 8, 25) - Date.parse(today + "T00:00:00Z")) / 864e5);
  const el = document.getElementById("count");
  el.textContent = days > 1 ? `There are ${days} days to go.` : days === 1 ? "It is tomorrow." : days === 0 ? "It is today." : "Thank you for celebrating with us.";

  if (RSVP_URL) {
    document.getElementById("rsvp-title").textContent = "RSVP";
    document.getElementById("rsvp-text").textContent = "Please let us know whether you can make it.";
    const a = document.getElementById("rsvp-link");
    a.href = RSVP_URL;
    a.hidden = false;
  }
}
