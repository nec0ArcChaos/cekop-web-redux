// The Android steps behind the scripts in package.json:
//
//   node scripts/android.mjs key      makes the key that signs the APK, once
//   node scripts/android.mjs apk      builds the signed APK into release/
//   node scripts/android.mjs install  puts a debug build on the phone on USB
//
// "apk" and "install" expect the web app to be built and copied in already,
// which `pnpm apk` and `pnpm android` do first.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const pos = fileURLToPath(new URL("..", import.meta.url));
const android = join(pos, "android");
const windows = process.platform === "win32";

// Outside the repo, so that it is never committed. Read by
// android/app/build.gradle.
const signing = join(homedir(), ".cerita-kopi");
const signingFile = join(signing, "kasir-release.properties");
const keystore = join(signing, "kasir-release.jks");

const commands = { key: makeKey, apk: buildApk, install: installDebug };
const command = commands[process.argv[2]];
if (!command) fail("Pakai: node scripts/android.mjs key | apk | install");
command();

function makeKey() {
  if (existsSync(signingFile) || existsSync(keystore)) {
    fail(
      `Kunci sudah ada di ${signing}. Kunci yang baru tidak bisa memperbarui ` +
        "aplikasi yang sudah terpasang, jadi yang lama tidak diganti.",
    );
  }
  mkdirSync(signing, { recursive: true });
  // PKCS #12 has one password for the file and the key in it.
  const password = randomBytes(24).toString("base64url");
  run(
    keytool(),
    [
      "-genkeypair",
      ...["-keystore", keystore, "-storetype", "PKCS12"],
      ...["-alias", "kasir", "-keyalg", "RSA", "-keysize", "4096"],
      ...["-validity", "10000", "-dname", "CN=Cerita Kopi, O=Cerita Kopi"],
      // From the environment, so that it is not in the list of processes.
      ...["-storepass:env", "KASIR_KEY_PASSWORD"],
    ],
    { env: { ...process.env, KASIR_KEY_PASSWORD: password } },
  );
  writeFileSync(
    signingFile,
    [
      "# Signs the Kasir Cerita Kopi APK. Keep a copy of this folder somewhere safe.",
      "storeFile=kasir-release.jks",
      `storePassword=${password}`,
      "keyAlias=kasir",
      `keyPassword=${password}`,
      "",
    ].join("\n"),
  );
  console.log(
    `\nKunci dibuat di ${signing}. Simpan salinan folder itu di tempat aman: ` +
      "tanpa kunci ini, versi baru tidak bisa dipasang di atas yang lama.",
  );
}

function buildApk() {
  if (!existsSync(signingFile)) {
    fail(`Belum ada kunci di ${signing}. Buat dulu dengan: pnpm apk:key`);
  }
  gradle("assembleRelease");
  const { version } = JSON.parse(
    readFileSync(join(pos, "package.json"), "utf8"),
  );
  const name = `kasir-cerita-kopi-${version}.apk`;
  mkdirSync(join(pos, "release"), { recursive: true });
  copyFileSync(
    join(android, "app/build/outputs/apk/release/app-release.apk"),
    join(pos, "release", name),
  );
  console.log(`\nSiap dipasang: release/${name}`);
}

function installDebug() {
  gradle("installDebug");
}

function gradle(task) {
  const env = { ...process.env };
  env.ANDROID_HOME ??= defaultSdk();
  // A .bat file only starts through the shell, which takes one line. Through
  // sh, gradlew does not need to be executable, which a commit from Windows
  // does not mark.
  if (windows) {
    run(`.\\gradlew.bat ${task}`, [], { cwd: android, env, shell: true });
  } else {
    run("sh", ["gradlew", task], { cwd: android, env });
  }
}

/** Where Android Studio and the command-line tools put the SDK. */
function defaultSdk() {
  if (windows) return join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
  if (process.platform === "darwin") {
    return join(homedir(), "Library", "Android", "sdk");
  }
  return join(homedir(), "Android", "Sdk");
}

function keytool() {
  const name = windows ? "keytool.exe" : "keytool";
  const home = process.env.JAVA_HOME;
  return home ? join(home, "bin", name) : name;
}

function run(file, args, options) {
  const result = spawnSync(file, args, { stdio: "inherit", ...options });
  if (result.error) fail(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
