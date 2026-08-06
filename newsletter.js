/* Osmosis — newsletter signup (shared across pages).
 *
 * Set BUTTONDOWN_USERNAME to your Buttondown username (free tier:
 * buttondown.com) and the form posts straight to their embed endpoint —
 * no server needed. Left empty, signups are stored locally as a stub.
 */

const BUTTONDOWN_USERNAME = "";

(function () {
  const form = document.getElementById("newsletter-form");
  if (!form) return;
  const note = document.getElementById("newsletter-note");

  if (BUTTONDOWN_USERNAME) {
    form.action = `https://buttondown.com/api/emails/embed-subscribe/${BUTTONDOWN_USERNAME}`;
    form.method = "post";
    form.target = "_blank";
    form.addEventListener("submit", (e) => {
      const email = document.getElementById("newsletter-email").value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        e.preventDefault();
        note.textContent = "Please enter a valid email address.";
        return;
      }
      note.textContent = "Almost there — confirm in the tab that just opened.";
    });
    return;
  }

  // No provider configured: keep the honest local stub.
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("newsletter-email").value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      note.textContent = "Please enter a valid email address.";
      return;
    }
    const subs = JSON.parse(localStorage.getItem("osmosis-subscribers") || "[]");
    if (!subs.includes(email)) subs.push(email);
    localStorage.setItem("osmosis-subscribers", JSON.stringify(subs));
    form.reset();
    note.textContent = "You're on the list. (Prototype: delivery isn't wired up yet.)";
  });
})();
