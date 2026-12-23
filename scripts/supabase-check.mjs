/** Says whether .env.local points at a Supabase project with Atrium's tables. It changes nothing and never prints a key. */
const names = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];
const missing = names.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.log(`Fill in ${missing.join(", ")} in .env.local first.`);
  process.exit(1);
}
const [address, publishable, secret] = names.map((name) => process.env[name]);
let failed = false;
const say = (ok, good, bad) => {
  failed ||= !ok;
  console.log(ok ? `OK    ${good}` : `STOP  ${bad}`);
};
const ask = async (key, path) => {
  try {
    const response = await fetch(new URL(path, address), { headers: { apikey: key } });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
};

const login = await ask(publishable, "/auth/v1/settings");
say(login.status === 200, "The address and publishable key work.", "The address or publishable key is wrong, or there is no internet.");
if (login.status === 200) {
  say(login.body.disable_signup === true, "Strangers cannot make accounts.", "Turn off new sign-ups under Authentication, in the sign-in settings.");
  const classes = await ask(secret, "/rest/v1/classes?select=id");
  say(
    classes.status === 200 && classes.body.length > 0,
    "The secret key works, and the tables and class list are there.",
    classes.status === 200
      ? "The tables are there, but the class list is empty. Run first-details.sql."
      : classes.status === 404
        ? "The tables are not there yet. Run the tables file."
        : `The secret key was refused (${classes.status}).`,
  );
  if (classes.status === 200) {
    const stranger = await ask(publishable, "/rest/v1/children?select=id");
    say([401, 403].includes(stranger.status), "Someone who is not signed in cannot read children.", "The children table is not locked. Tell Claude before adding anything.");
  }
}
process.exit(failed ? 1 : 0);
