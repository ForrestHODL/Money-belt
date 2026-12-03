# Money Belt

> ## ⚠️ Beta  -  you accept all risk
>
> **Money Belt is beta, experimental wallet software.** It is **not** audited for production use. Much of the project was developed with **AI-assisted coding**; defects may remain.
>
> **By installing, building, or using Money Belt you take full responsibility** for any outcome, including **loss of Bitcoin**. Use only amounts you can afford to lose. Maintain your own offline phrase backup.
>
> All shipped versions are **beta** (current: **`v0.1.0-beta.4`**). Full notice: **[docs/BETA.md](docs/BETA.md)**.

Stealth Android **mainnet** Bitcoin wallet: it opens as a graphing calculator. StrongBox + **YubiKey 5 NFC (PIV)** guard the seed on the device. You supply your own [Mempool](https://mempool.space/) API (clearnet or `.onion` + Tor). Money Belt does **not** generate a seed for you - you import a BIP39 phrase you created offline.

**Package id (Money Belt build):** `io.moneybelt.wallet`  -  can install beside a personal build.

## Video tutorial

GitHub cannot play inline video in the README; click the thumbnail to open the tutorial on YouTube.

[![Money Belt tutorial](https://img.youtube.com/vi/mhGb63W9YQc/hqdefault.jpg)](https://youtu.be/mhGb63W9YQc)

**Watch:** [https://youtu.be/mhGb63W9YQc](https://youtu.be/mhGb63W9YQc)

## Screenshots

The launcher name is **Graphing Calculator**. Wallet flows open only after your app PIN (from the calculator) and, when enrolled, **YubiKey NFC + PIV PIN**.

| | |
|:---:|:---:|
| **Calculator disguise (home screen)** | **App drawer**  -  looks like a normal calculator app |
| ![TI-84 style calculator front](docs/screenshots/01-calculator-disguise.png) | ![Graphing Calculator in the launcher](docs/screenshots/05-launcher-app-drawer.png) |
| **YubiKey unlock** (StrongBox + PIV) | **Startup**  -  Tor optional for `.onion` Mempool |
| ![Hold YubiKey to finish unlock](docs/screenshots/02-yubikey-unlock.png) | ![Network setup / Tor ready](docs/screenshots/03-network-setup-tor.png) |
| **Receive**  -  native segwit, labels, QR | |
| ![Receive bitcoin with QR and bc1 address](docs/screenshots/04-receive-bitcoin.png) | |

---

## Get the APK

**Latest release:** [v0.1.0-beta.4](https://github.com/ForrestHODL/Money-belt/releases/latest) (beta software)

1. Open **[Releases](https://github.com/ForrestHODL/Money-belt/releases/latest)** on GitHub, or use the **Releases** link on the repo homepage.
2. Download **`money-belt-v0.1.0-beta.4.apk`** (arm64).
3. Install:
   - **ADB:** `adb install -r money-belt.apk`
   - **Or** copy to the phone → allow “Install unknown apps” for your file app → open the APK.

The launcher shows **Graphing Calculator**. That is intentional.

**v0.1.0-beta.4 package name:** the published APK uses Android package `com.graphingcalc.tools`. Building from source with `MONEY_BELT_VARIANT=public` produces `io.moneybelt.wallet` so it can sit beside a personal install. On Windows, native release builds may hit path-length limits - use **WSL/Linux** or CI for `io.moneybelt.wallet` builds.

### Verify the download

Before installing, check **SHA-256** against the value in the [release notes](https://github.com/ForrestHODL/Money-belt/releases/tag/v0.1.0-beta.4) or [`release/SHA256SUMS`](release/SHA256SUMS).

**Windows (PowerShell)** after download:

```powershell
(Get-FileHash .\money-belt-v0.1.0-beta.4.apk -Algorithm SHA256).Hash.ToLower()
```

**Linux / macOS / WSL:**

```bash
sha256sum money-belt-v0.1.0-beta.4.apk
```

The hash must match exactly. More detail: [docs/VERIFY_DOWNLOAD.md](docs/VERIFY_DOWNLOAD.md).

---

## Before you start (hardware & backend)

| Requirement | Why |
|-------------|-----|
| Android phone with **StrongBox** | Hardware AES wrap for the vault |
| **YubiKey 5 NFC** | PIV RSA wrap; NFC during unlock and first setup |
| **Your Mempool base URL** | Block explorer / broadcast / fees (self-hosted recommended) |
| **BIP39 phrase (12 or 24 words)** | Created **offline** by you - see below |
| **NFC on** | Settings → NFC enabled for Yubi steps |

Optional: Tor in **Settings → Network** for `.onion` Mempool hosts.

---

## Create your recovery phrase offline (required)

Money Belt **only imports** a phrase. Pick one path:

### Option A  -  BIP85 (deterministic child mnemonic)

Use a BIP85-compatible tool offline (another hardware wallet, Specter, etc.) to derive a **12- or 24-word** mnemonic dedicated to this phone. Write it on paper or steel **before** opening Money Belt.

### Option B  -  Eleven dice words + Money Belt checksum (12-word)

1. Offline, roll dice and map to [BIP39 wordlist](https://github.com/bitcoin/bips/blob/master/bip-0039/english.txt) until you have **11 valid words**.
2. In setup (**Import 12 or 24 words**), type those **11 words**.
3. Tap **Fill checksum** (leftover entropy bits `0000000`) or pick **one of 128 valid 12th words** from the list. Each word’s checksum satisfies [BIP39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki).
4. For **24 words**, enter **23 words**, then pick **one of 8 valid 24th words** (the first 3 bits of that word supply the remaining entropy; Fill checksum uses `000`).

**Derivation:** receive and change use **hardened** address indices (`m/84'/0'/0'/0/0'`, not `…/0/0`). This differs from earlier beta APKs; use the matching version or standard BIP84 software for restore.

General offline guidance (dice / entropy):  
**[Blockstream  -  Generate a recovery phrase offline](https://help.blockstream.com/generate-recovery-phrase-offline)**

Never photograph the phrase. Never paste it into cloud notes.

---

## First-time enrollment (step by step)

### 1. Open the app

You see a **graphing calculator**. It behaves like a normal calculator.

### 2. Start account creation

1. Tap **MODE** (top left).
2. Tap **Create an account**.
3. Choose a **6-digit PIN** and confirm it.  
   This PIN is how you open the wallet from the calculator keypad later (not the Yubi PIV PIN).

### 3. Setup wizard

You walk through:

1. **StrongBox**  -  Probes hardware. Use a **physical phone** (emulator can skip some steps for dev only).
2. **Connect Mempool**  -  Enter your Mempool API URL (e.g. `https://your-host/api` or `http://xxxx.onion/api`). Run **Test connection**.
3. **Import 12 or 24 words**  -  Paste or type your **offline** phrase (or 11/23 words + checksum as above). Confirm fingerprint if shown.
4. **Bind YubiKey**  -  Enter your **YubiKey PIV PIN** (4–8 digits). Hold the **YubiKey 5 NFC** on the phone **10–15 seconds** while it generates a PIV RSA key. Do not remove early.

When finished, you land in the wallet tabs (balance, send, receive, etc.).

---

## Daily use: unlock from the calculator

1. Open **Graphing Calculator**.
2. Type your **6-digit app PIN** on the calculator keys (same digits as enrollment).
3. If the vault uses YubiKey (normal on a phone):
   - You are taken to the unlock screen.
   - Enter **Yubi PIV PIN**, hold the YubiKey on the NFC antenna until unlock completes.
4. Wallet loads (brief network sync).

Wrong app PIN too many times **wipes the local vault** (phrase is not on the phone - restore only by re-importing your backup words).

**Send** uses **app PIN only** (no second Yubi tap) while the session is unlocked.

**Auto-lock:** sessions end after **15 minutes** in the app or when you leave the app (see Settings → Auto-lock).

---

## Build the APK yourself

```bash
npm install
set MONEY_BELT_VARIANT=public
node scripts/build-apk.js
```

Output: `dist/money-belt.apk` (arm64).

## Develop

```bash
npx expo start
npx tsc --noEmit
```

## Documentation

| Doc | Purpose |
|-----|---------|
| [docs/BETA.md](./docs/BETA.md) | **Beta / AI-assisted / your risk** |
| [SECURITY.md](./SECURITY.md) | Vulnerability disclosure (private reports) |
| [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md) | Security goals and limits |
| [docs/VERIFY_DOWNLOAD.md](./docs/VERIFY_DOWNLOAD.md) | SHA-256 APK verification |

**Found a security issue?** [Report privately via GitHub Security Advisories](https://github.com/ForrestHODL/Money-belt/security/advisories/new) - not a public issue.

## Support the project

If Money Belt is useful to you, you can tip or support development on **[coinos.io/moneybelt](https://coinos.io/moneybelt)** (Lightning / on-chain as offered there). Optional - not required to use the wallet.

## License

MIT  -  see [LICENSE](./LICENSE).