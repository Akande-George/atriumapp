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
const ask = async (key, path, body) => {
  try {
    const options = body ? { method: "POST", body: JSON.stringify(body) } : {};
    const response = await fetch(new URL(path, address), { ...options, headers: { apikey: key, "Content-Type": "application/json" } });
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

    const load = { staff: null, campus: null, known: { staff_profiles: 0 } };
    const people = await ask(secret, "/rest/v1/rpc/atrium_load", load);
    say(people.status === 200, "The server functions are there.", "The server functions are not there yet. Run the server_functions file.");
    if (people.status === 200) {
      const blocked = await ask(publishable, "/rest/v1/rpc/atrium_load", load);
      say([401, 403, 404].includes(blocked.status), "Only the server can use them.", "The server functions are not locked. Tell Claude before adding anything.");
      const heads = people.body.staff_profiles.changed.filter((item) => item.role === "church_admin" && item.status === "active" && item.user_id);
      say(heads.length > 0, "There is a head admin who can sign in.", "No head admin has a login yet. Add the user under Authentication, then run first-details.sql.");
      const bucket = await ask(secret, "/storage/v1/bucket/files");
      say(bucket.status === 200 && bucket.body.public === false, "Files have a private place.", "The private place for files is missing or public. Run the server_functions file.");
    }
  }
}
const { RESEND_API_KEY, EMAIL_FROM, APP_URL } = process.env;
if (!RESEND_API_KEY && !EMAIL_FROM) {
  console.log("NOTE  Email is not set up, so you send password links yourself.");
} else {
  say(RESEND_API_KEY && EMAIL_FROM && APP_URL, "The three email settings are filled in.", "Email needs RESEND_API_KEY, EMAIL_FROM and APP_URL.");
  say(
    /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(EMAIL_FROM ?? ""),
    "The sender is written correctly.",
    "EMAIL_FROM must look like this, with the < and >: Atrium <atrium@your-domain.org>",
  );
  console.log("NOTE  This cannot see whether your domain is verified. Look for \"Verified\" under Domains in Resend.");
  // Sends nothing. A key that may only send is refused here by name, which shows that it is real.
  const answer = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "User-Agent": "atrium" } }).catch(() => null);
  const problem = answer && !answer.ok ? await answer.json().catch(() => ({})) : {};
  say(answer?.ok || problem.name === "restricted_api_key", "The Resend key works.", "Resend refused the key, or there is no internet.");
}
process.exit(failed ? 1 : 0);
