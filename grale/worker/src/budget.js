// Keeps spending under the limits set in wrangler.jsonc, and remembers how each
// day went. There is one of these for the whole demo.
//
// Every paid request first reserves the most it could cost, then settles for
// what it did cost, so requests arriving together can't overshoot the limit.
// Amounts are in millionths of a dollar. Days are UTC.

import { DurableObject } from "cloudflare:workers";

const MILLION = 1e6;
const FREE_CHARACTERS = 1e6; // Google's free characters each month
const DOLLARS_PER_CHARACTER = 16 / 1e6;

const today = () => new Date().toISOString().slice(0, 10);

export class Budget extends DurableObject {
  recent = { minute: 0, counts: new Map() }; // address -> requests this minute

  constructor(state, env) {
    super(state, env);
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, spent INTEGER DEFAULT 0, refused INTEGER DEFAULT 0, reached TEXT, crowded INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS addresses (day TEXT, address TEXT, spent INTEGER DEFAULT 0, PRIMARY KEY (day, address));
      CREATE TABLE IF NOT EXISTS voice (month TEXT PRIMARY KEY, characters INTEGER DEFAULT 0);
    `);
  }

  one(query, ...values) {
    return this.sql.exec(query, ...values).toArray()[0];
  }

  spentToday() {
    return this.one("SELECT spent FROM days WHERE day = ?", today())?.spent ?? 0;
  }

  spentBy(address) {
    return this.one("SELECT spent FROM addresses WHERE day = ? AND address = ?", today(), address)?.spent ?? 0;
  }

  // What reading this many characters aloud will really cost.
  voiceCost(characters) {
    const used = this.one("SELECT characters FROM voice WHERE month = ?", today().slice(0, 7))?.characters ?? 0;
    const paid = Math.min(characters, Math.max(0, used + characters - FREE_CHARACTERS));
    return Math.ceil(paid * DOLLARS_PER_CHARACTER * MILLION);
  }

  // Is there anything left for this address?
  available(address) {
    const mine = this.spentBy(address) < this.env.ADDRESS_DOLLARS * MILLION;
    const open = this.spentToday() < this.env.DAILY_DOLLARS * MILLION;
    return { live: mine && open, voice: mine && (open || this.voiceCost(1) === 0) };
  }

  // Counts a request that costs nothing yet. False means it came too fast.
  allowRequest(address) {
    const minute = Math.floor(Date.now() / 60_000);
    if (this.recent.minute !== minute) this.recent = { minute, counts: new Map() };
    const count = (this.recent.counts.get(address) ?? 0) + 1;
    this.recent.counts.set(address, count);
    return count <= this.env.REQUESTS_PER_MINUTE;
  }

  // Returns { id } to settle with, or { refused: "day" | "address" }.
  // An address is charged for Google's free characters too, so that one
  // visitor can't use them all up.
  reserve(address, { dollars = 0, characters = 0 }) {
    const cost = Math.ceil(dollars * MILLION) + this.voiceCost(characters);
    const share = Math.ceil((dollars + characters * DOLLARS_PER_CHARACTER) * MILLION);
    const day = today();
    if (this.spentBy(address) + share > this.env.ADDRESS_DOLLARS * MILLION) {
      this.sql.exec("INSERT INTO days (day, crowded) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET crowded = crowded + 1", day);
      console.warn("One address reached its daily limit");
      return { refused: "address" };
    }
    if (cost && this.spentToday() + cost > this.env.DAILY_DOLLARS * MILLION) {
      this.sql.exec(`INSERT INTO days (day, refused, reached) VALUES (?, 1, ?)
        ON CONFLICT (day) DO UPDATE SET refused = refused + 1, reached = COALESCE(reached, excluded.reached)`,
        day, new Date().toISOString().slice(11, 16));
      console.warn("The daily limit is reached");
      return { refused: "day" };
    }
    this.sql.exec("DELETE FROM addresses WHERE day < ?", day);
    const reservation = { day, address, cost, share, characters };
    this.add(reservation, 1);
    return { reservation };
  }

  // Replaces a reservation with what the request cost. Nothing is passed for a
  // request that failed without being billed.
  settle(reservation, { dollars = 0, characters = 0 } = {}) {
    if (characters) return; // audio is billed by its text, which was known all along
    this.add(reservation, -1);
    const cost = Math.ceil(dollars * MILLION);
    this.add({ ...reservation, cost, share: cost, characters: 0 }, 1);
  }

  add({ day, address, cost, share, characters }, sign) {
    this.sql.exec("INSERT INTO days (day, spent) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET spent = spent + excluded.spent", day, sign * cost);
    this.sql.exec("INSERT INTO addresses (day, address, spent) VALUES (?, ?, ?) ON CONFLICT (day, address) DO UPDATE SET spent = spent + excluded.spent", day, address, sign * share);
    if (characters) this.sql.exec("INSERT INTO voice (month, characters) VALUES (?, ?) ON CONFLICT (month) DO UPDATE SET characters = characters + excluded.characters", day.slice(0, 7), sign * characters);
  }

  // A plain-text table, newest day first.
  report() {
    const days = this.sql.exec("SELECT * FROM days ORDER BY day DESC").toArray();
    const voice = this.sql.exec("SELECT * FROM voice ORDER BY month DESC").toArray();
    const reached = days.filter(day => day.reached);
    return [
      `Daily limit: $${this.env.DAILY_DOLLARS}. Reached on ${reached.length} of ${days.length} days.`,
      "",
      "Day (UTC)    Spent    Limit reached",
      ...days.map(({ day, spent, refused, reached, crowded }) =>
        `${day}   $${(spent / MILLION).toFixed(3)}   ${reached ? `at ${reached}, ${refused} requests got saved versions` : "no"}${crowded ? `; ${crowded} refused because one address used its share` : ""}`),
      "",
      ...voice.map(({ month, characters }) => `Google voice, ${month}: ${characters.toLocaleString("en-US")} characters of ${FREE_CHARACTERS.toLocaleString("en-US")} free`),
    ].join("\n");
  }
}
