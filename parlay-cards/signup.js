// The email sign-up in the footer. The shop saves the addresses: see /signup in shop/.
(() => {
const form = document.getElementById('signup');
form.addEventListener('submit', async event => {
  event.preventDefault();
  const email = form.elements.email, button = form.querySelector('button'), note = document.getElementById('signed');
  const say = (kind, words) => { note.className = kind; note.textContent = words; };
  const bad = () => { say('bad', "That email doesn't look right. Please check it."); email.focus(); };
  email.value = email.value.trim();
  if (!email.value || !email.checkValidity()) return bad();
  button.disabled = true;
  say('', 'Signing you up...');
  try {
    const answer = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
    if (answer.status === 400) bad();
    else if (answer.ok && (await answer.json()).ok) { say('done', "You're signed up. We'll email you when there's a new release."); form.reset(); }
    else throw 0;
  } catch { say('bad', "That didn't go through. Please try again in a few minutes."); }
  button.disabled = false;
});
})();
