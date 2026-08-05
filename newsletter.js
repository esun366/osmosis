/* Osmosis — newsletter signup (prototype stub, shared across pages) */

(function () {
  const form = document.getElementById("newsletter-form");
  if (!form) return;
  const note = document.getElementById("newsletter-note");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("newsletter-email").value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      note.textContent = "Please enter a valid email address.";
      return;
    }
    // Prototype: store locally. Swap for a real provider (Buttondown, etc.) later.
    const subs = JSON.parse(localStorage.getItem("osmosis-subscribers") || "[]");
    if (!subs.includes(email)) subs.push(email);
    localStorage.setItem("osmosis-subscribers", JSON.stringify(subs));
    form.reset();
    note.textContent = "You're on the list. (Prototype: delivery isn't wired up yet.)";
  });
})();
