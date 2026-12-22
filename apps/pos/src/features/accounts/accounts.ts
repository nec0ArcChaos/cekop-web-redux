import { Refusal, refuseField } from "@cerita-kopi/ui/refusal.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";
import {
  fits,
  hide,
  newRecoveryCode,
  normalCode,
  type Secret,
} from "./secrets.ts";

export type Role = "admin" | "barista";

export const roleNames: Record<Role, string> = {
  admin: "Admin",
  barista: "Barista",
};

/** What the app shows of an account. */
export type Profile = {
  id: string;
  name: string;
  username: string;
  role: Role;
  /** Admins always may. */
  mayDiscount: boolean;
  active: boolean;
};

export type Account = Profile & { password: Secret };

/** What an admin fills in. */
export type AccountInput = Pick<
  Profile,
  "name" | "username" | "role" | "mayDiscount" | "active"
>;

export const PASSWORD_LENGTH = 10;

/** Who is logged in, if the POS has accounts yet. */
export type Session = { started: boolean; account: Profile | null };

export const readSession = () =>
  withStorage(async (storage): Promise<Session> => {
    const started = (await storage.count("accounts")) > 0;
    const id = (await storage.get("state", "session")) as string | undefined;
    const account = id ? await storage.get("accounts", id) : undefined;
    return {
      started,
      account: account?.active ? toProfile(account) : null,
    };
  });

/** Admins first, then by name. */
export const listAccounts = () =>
  withStorage(async (storage) =>
    (await storage.getAll("accounts"))
      .map(toProfile)
      .sort(
        (a, b) =>
          Number(b.role === "admin") - Number(a.role === "admin") ||
          a.name.localeCompare(b.name, "id"),
      ),
  );

/** A new recovery code, which is only shown this once. */
type WithCode = { account: Profile; code: string };

/** Makes the first account, an admin, and logs it in. */
export async function startTill(
  input: Pick<Profile, "name" | "username">,
  password: string,
): Promise<WithCode> {
  const account = await newAccount(
    { ...input, role: "admin", mayDiscount: false, active: true },
    password,
  );
  const { code, recovery } = await newRecovery();
  return withStorage((storage) =>
    inOneStep(storage, ["accounts", "state"], async (step) => {
      if ((await step.objectStore("accounts").count()) > 0)
        throw new Refusal("Kasir ini sudah disiapkan. Masuk dengan akunmu.");
      await step.objectStore("accounts").add(account);
      await step.objectStore("state").put(recovery, "recovery");
      await step.objectStore("state").put(account.id, "session");
      return { account: toProfile(account), code };
    }),
  );
}

export async function addAccount(
  input: AccountInput,
  password: string,
  by: Profile,
) {
  const account = await newAccount(input, password);
  return withStorage((storage) =>
    inOneStep(storage, ["accounts"], async (step) => {
      await requireAdmin(step.objectStore("accounts"), by);
      await requireFreeUsername(step.objectStore("accounts"), account);
      await step.objectStore("accounts").add(account);
      return toProfile(account);
    }),
  );
}

export async function changeAccount(
  id: string,
  input: AccountInput,
  by: Profile,
) {
  const changes = clean(input);
  return withStorage((storage) =>
    inOneStep(storage, ["accounts"], async (step) => {
      await requireAdmin(step.objectStore("accounts"), by);
      const account = await step.objectStore("accounts").get(id);
      if (!account) throw new Refusal("Akun ini tidak ada.");
      // Then there is always an admin left.
      if (id === by.id && (changes.role !== "admin" || !changes.active))
        throw new Refusal(
          "Peranmu sendiri tidak bisa diubah, dan akunmu sendiri tidak bisa dinonaktifkan. Minta admin lain.",
        );
      const changed = { ...account, ...changes };
      await requireFreeUsername(step.objectStore("accounts"), changed);
      await step.objectStore("accounts").put(changed);
      return toProfile(changed);
    }),
  );
}

/** For someone who forgot theirs. */
export async function setPassword(id: string, password: string, by: Profile) {
  const secret = await hidePassword(password);
  await withStorage((storage) =>
    inOneStep(storage, ["accounts"], async (step) => {
      await requireAdmin(step.objectStore("accounts"), by);
      const account = await step.objectStore("accounts").get(id);
      if (!account) throw new Refusal("Akun ini tidak ada.");
      await step.objectStore("accounts").put({ ...account, password: secret });
    }),
  );
}

export async function changeOwnPassword(
  id: string,
  current: string,
  next: string,
) {
  const account = await withStorage((storage) => storage.get("accounts", id));
  if (!account) throw new Refusal("Akun ini tidak ada.");
  if (!(await fits(current, account.password)))
    throw refuseField("currentPassword", "Password ini salah.");
  const secret = await hidePassword(next, "newPassword");
  await withStorage((storage) =>
    inOneStep(storage, ["accounts"], async (step) => {
      const latest = await step.objectStore("accounts").get(id);
      if (latest)
        await step.objectStore("accounts").put({ ...latest, password: secret });
    }),
  );
}

export async function logIn(username: string, password: string) {
  waitAfterFailures();
  const account = await withStorage((storage) =>
    storage.getFromIndex("accounts", "username", normalUsername(username)),
  );
  if (!account || !(await fits(password, account.password))) {
    countFailure();
    throw new Refusal("Username atau password salah.");
  }
  failures = 0;
  if (!account.active)
    throw new Refusal(
      "Akun ini sudah dinonaktifkan. Minta admin mengaktifkannya lagi.",
    );
  await withStorage((storage) =>
    inOneStep(storage, ["state"], (step) =>
      step.objectStore("state").put(account.id, "session"),
    ),
  );
  return toProfile(account);
}

export const logOut = () =>
  withStorage((storage) =>
    inOneStep(storage, ["state"], (step) =>
      step.objectStore("state").delete("session"),
    ),
  );

/**
 * For an admin who forgot their password. The code is used up, so it gives a
 * new one.
 */
export async function recover(
  username: string,
  code: string,
  password: string,
): Promise<WithCode> {
  waitAfterFailures();
  const recovery = (await withStorage((storage) =>
    storage.get("state", "recovery"),
  )) as Secret | undefined;
  if (!recovery || !(await fits(normalCode(code), recovery))) {
    countFailure();
    throw refuseField("code", "Kode pemulihan ini salah.");
  }
  failures = 0;
  const secret = await hidePassword(password, "newPassword");
  const next = await newRecovery();
  return withStorage((storage) =>
    inOneStep(storage, ["accounts", "state"], async (step) => {
      const accounts = step.objectStore("accounts");
      const account = await accounts
        .index("username")
        .get(normalUsername(username));
      if (account?.role !== "admin")
        throw refuseField("username", "Tidak ada admin dengan username ini.");
      const recovered = { ...account, active: true, password: secret };
      await accounts.put(recovered);
      await step.objectStore("state").put(next.recovery, "recovery");
      await step.objectStore("state").put(account.id, "session");
      return { account: toProfile(recovered), code: next.code };
    }),
  );
}

/** For an admin who lost the old one, which then no longer works. */
export async function renewRecoveryCode(by: Profile) {
  const { code, recovery } = await newRecovery();
  await withStorage((storage) =>
    inOneStep(storage, ["accounts", "state"], async (step) => {
      await requireAdmin(step.objectStore("accounts"), by);
      await step.objectStore("state").put(recovery, "recovery");
    }),
  );
  return code;
}

/** Hides the password before the storage is opened, see `inOneStep`. */
async function newAccount(input: AccountInput, password: string) {
  return {
    id: crypto.randomUUID(),
    ...clean(input),
    password: await hidePassword(password),
  } satisfies Account;
}

async function newRecovery() {
  const code = newRecoveryCode();
  return { code, recovery: await hide(normalCode(code)) };
}

function hidePassword(password: string, field = "password") {
  if (password.length < PASSWORD_LENGTH)
    throw refuseField(field, `Minimal ${PASSWORD_LENGTH} karakter.`);
  if (password.length > 200)
    throw refuseField(field, "Paling banyak 200 karakter.");
  return hide(password);
}

const normalUsername = (username: string) => username.trim().toLowerCase();

/** The same rules as for an account of the back office. */
function clean(input: AccountInput): AccountInput {
  const name = input.name.trim().replaceAll(/\s+/g, " ");
  const username = normalUsername(input.username);
  if (!name) throw refuseField("name", "Wajib diisi.");
  if (name.length > 50) throw refuseField("name", "Paling banyak 50 karakter.");
  if (!/^[a-z0-9._-]{3,30}$/.test(username))
    throw refuseField(
      "username",
      "Pakai 3 sampai 30 huruf kecil atau angka. Titik, strip, dan garis bawah juga boleh.",
    );
  const admin = input.role === "admin";
  return {
    name,
    username,
    role: admin ? "admin" : "barista",
    mayDiscount: !admin && input.mayDiscount,
    active: input.active,
  };
}

/** What the checks below need of the storage. */
type AccountStore = {
  get(id: string): Promise<Account | undefined>;
  index(name: "username"): {
    get(username: string): Promise<Account | undefined>;
  };
};

async function requireAdmin(accounts: AccountStore, by: Profile) {
  const account = await accounts.get(by.id);
  if (account?.role !== "admin" || !account.active)
    throw new Refusal("Cuma admin yang bisa melakukan ini.");
}

async function requireFreeUsername(
  accounts: AccountStore,
  { id, username }: Pick<Account, "id" | "username">,
) {
  const other = await accounts.index("username").get(username);
  if (other && other.id !== id)
    throw refuseField("username", "Username ini sudah dipakai.");
}

const toProfile = (account: Account): Profile => ({
  id: account.id,
  name: account.name,
  username: account.username,
  role: account.role,
  mayDiscount: account.mayDiscount,
  active: account.active,
});

/** Admins always may. */
export const mayGiveDiscount = ({ role, mayDiscount }: Profile) =>
  role === "admin" || mayDiscount;

// Guessing a password at the till takes long. Loading the page again starts
// over, but someone at the till would be seen doing that.
const MOST_FAILURES = 5;
const PAUSE = 30_000;
let failures = 0;
let pausedUntil = 0;

function waitAfterFailures() {
  if (Date.now() < pausedUntil)
    throw new Refusal("Terlalu sering salah. Tunggu 30 detik, lalu coba lagi.");
}

function countFailure() {
  failures++;
  if (failures < MOST_FAILURES) return;
  failures = 0;
  pausedUntil = Date.now() + PAUSE;
}
