# Pocket Bitcoin — threat model

This document describes what the wallet is designed to protect against, what it deliberately does **not** protect against, and who learns what when you use it. It reflects the **mainnet-only** Android build in this repository (calculator disguise, Mempool backend, optional Tor for `.onion` hosts).

**Audience:** You, when deciding whether this wallet matches your risk tolerance—not a formal security audit.

---

## 1. Goals and assumptions

### What we optimize for

| Goal | Mechanism (high level) |
|------|------------------------|
| **Plausible deniability on the home screen** | Default surface is a graphing calculator; wallet routes are behind an app PIN. |
| **Seed not stored in plaintext on disk** | BIP39 phrase encrypted at rest; unwrap requires app PIN and (when enrolled) StrongBox + YubiKey PIV. |
| **Limit exposure after unlock** | Auto-lock clears the in-memory seed (`wipeDerived`); re-signing requires app PIN while session is live (YubiKey only at vault unlock). |
| **You choose the chain backend** | Mainnet has **no** public default Mempool URL—balance, history, broadcast, and fees go to **your** configured API. |
| **Optional network privacy to your node** | When Tor is on, HTTP to **`.onion`** Mempool URLs uses the in-app Tor client (Android). |

### Assumptions (if these are false, the model breaks)

- You run a **trustworthy** Mempool (or compatible) instance—or accept what that operator can see.
- Physical access to an **unlocked** session is out of scope (attacker can sign).
- Android OS and hardware (Keystore, StrongBox, NFC stack) behave as documented.
- You **do not** rely on this app for seed backup: there is no in-app “view recovery phrase” flow by design; loss of vault **and** phrase means loss of funds.

---

## 2. Assets and trust boundaries

```mermaid
flowchart TB
  subgraph device [Your phone]
    UI[Calculator / wallet UI]
    MEM[Session: mnemonic + derived keys in RAM]
    VAULT[AsyncStorage: wrapped seed + chain indices]
    SB[StrongBox keystore key]
  end
  Yubi[YubiKey 5 NFC PIV]
  Net[Mempool API - HTTPS or onion]
  PJ[Payjoin receiver HTTPS]
  Tor[Tor network optional]

  UI --> MEM
  UI --> VAULT
  VAULT --> SB
  VAULT --> Yubi
  MEM --> Net
  Net --> Tor
  MEM --> PJ
  PJ --> Tor
```

| Asset | Where it lives | Protected by |
|-------|----------------|--------------|
| BIP39 mnemonic | Encrypted in vault; briefly in RAM when unlocked | PIN, StrongBox wrap, Yubi RSA wrap |
| Private keys / signatures | Derived in RAM during unlock / send | Same as mnemonic; wiped on lock |
| Wallet metadata (receive index, change index) | Vault JSON | Tampering affects sync, not key theft alone |
| Payment metadata (addresses, txs, UTXOs) | Fetched from Mempool; shown in UI | TLS or Tor; **not** hidden from the backend |
| App PIN / PIV PIN | Typed by user; not stored | User memory; PIN gates KEK unwrap |

**Trust boundaries:** anything past the Mempool HTTP API, Payjoin `pj=` endpoint, or Android OS is **outside** the wallet’s control.

---

## 3. Adversaries and mitigations

### A. Casual observer (shoulder, shared screenshot)

| Threat | Mitigation | Residual risk |
|--------|------------|----------------|
| Sees “bitcoin wallet” on launcher | Calculator icon and primary UX | Recent apps / notifications may still hint at activity |
| Reads balance on screen | Auto-lock; manual lock to calculator | Unlocked session is visible |
| Shoulder-surfing PIN at calculator | Same as any PIN UX | No biometric gate in this build |

### B. Thief with locked phone

| Threat | Mitigation | Residual risk |
|--------|------------|----------------|
| Offline extraction of vault blob | Seed ciphertext + layered wraps (PIN, StrongBox, Yubi) | Testing enrollments that **skip** StrongBox/Yubi are much weaker |
| Brute-force app PIN | **8** wrong app PINs (unlock or send) → **local vault wipe** (phrase not on phone afterward) | Weak PINs; wipe is destructive if you have no phrase backup |
| StrongBox / Yubi bypass | Production path expects hardware-proven StrongBox + bound YubiKey | Emulator / skip flags for development only |
| Forensics on RAM | `wipeDerived` on lock; not guaranteed against sophisticated cold RAM attack | Unlocked window is vulnerable |

### C. Malware on the same device

| Threat | Mitigation | Residual risk |
|--------|------------|----------------|
| Keylogger on PIN fields | Standard Android input; no custom hardening | Malware with accessibility / root can read PINs and screen |
| Clipboard sniffing | Addresses often user-typed or scanned | Copy/paste of addresses or txids is exposed |
| Vault file theft + exfil | Vault without PIN/Yubi is useless; with captured PIN+Yubi, game over | Rooted malware is largely out of scope |

### D. Network / infrastructure

| Threat | Mitigation | Residual risk |
|--------|------------|----------------|
| ISP sees you use Bitcoin | Use **`.onion`** Mempool base URL + Tor on | Cleartext HTTPS to a public hostname reveals interest to DNS/ISP |
| Malicious Mempool API | You configure URL; connection test in settings | API can lie about balance, censor broadcast, or log all queries |
| Wrong tx broadcast | App builds and signs locally; API only relays hex | API could return fake success text—verify on your node |
| Payjoin malicious receiver | BIP78 validation (inputs, fee, sequences); fallback broadcast original | Sophisticated proposals; v2/OHTTP not implemented |
| Payjoin endpoint learns IP | Tor only if endpoint is `.onion` | Clearnet `pj=` URLs see client IP unless proxied elsewhere |

**What Mempool sees when you use the wallet:** watched addresses (balance/history refresh), UTXO queries, fee estimates, raw tx hex on broadcast, and Tor exit behavior if you use onion **only for onion hosts**—clearnet URLs do not automatically go through Tor even when Tor is enabled.

### E. Supply chain

| Threat | Mitigation | Residual risk |
|--------|------------|----------------|
| Compromised npm dependency | Pin `@scure/*`, `@noble/*`; workspace release-age rule at monorepo root | No automated audit in CI for this app |
| Malicious APK | You build/sign locally (`build-apk.js`) | Install only your own builds |

---

## 4. Security controls (how pieces fit)

### 4.1 Calculator disguise

- Unlock path: calculator gesture/PIN → wallet unlock screen—not a obvious “Bitcoin” tab on first paint.
- **Does not** encrypt disk, hide traffic, or stop forensics if the wallet is found and unlocked.

### 4.2 Vault wrapping (enrollment order)

1. Random **KEK** encrypts the mnemonic (AES-GCM).
2. **App PIN** (salted KDF) encrypts the KEK.
3. Optional **StrongBox** encrypts the PIN-wrap blob.
4. Optional **YubiKey PIV RSA** encrypts the outer blob (needs PIV PIN + NFC for unwrap).

Unlock inverts the chain. `testingSkip` vaults skipped hardware layers for emulator work—**not** for mainnet money.

### 4.3 Session and memory

- **Unlock** derives BIP84 P2WPKH keys into a `DerivedWallet` (seed in RAM).
- **Lock / auto-lock** calls `wipeDerived` (zero-fill seed buffer) and drops session.
- **Send** checks app PIN against an in-memory verifier minted at unlock; signs with the live session (no Yubi re-wrap).

Auto-lock: **15 minutes** max unlocked session while the app may stay open; background delay is user-configurable (default **15 minutes** after leaving the app).

### 4.4 Chain layer (Mempool-only)

- No Esplora fallback; mainnet requires a **custom** backend URL.
- Errors are surfaced without dumping raw HTML where possible.
- **RBF:** sends default to `nSequence = 0xfffffffd` (BIP125 opt-in); fee bump is **not** implemented in-app.

### 4.5 Payjoin (BIP78 v1 sender)

- Triggered by BIP21 `pj=` (e.g. QR scan).
- Posts a signed, finalized original PSBT; validates proposal; signs sender inputs; broadcasts.
- On server/validation failure, broadcasts the **original** payment so funds are not stuck—receiver may still learn payment metadata on that tx.

**Not in scope:** SatoshiPortal-style Payjoin v2, OHTTP directory, or in-app receiver role.

### 4.6 Tor

- Default **Tor enabled** in settings storage, but traffic uses Tor **only** for URLs whose host ends with `.onion` (Android).
- Turning Tor off uses direct HTTP for onion URLs (will fail) and clearnet for https URLs.

---

## 5. Privacy notes (on-chain and off-chain)

| Topic | Behavior |
|-------|----------|
| Change addresses | BIP84 **internal** chain (`m/84'/0'/0'/1/k`) |
| Address reuse | Receive index advances; gap limit 20 on refresh |
| Coin selection | Simple largest-first / user coin control—not privacy-focused |
| Payjoin | Improves input ownership graph when receiver cooperates |
| Backend correlation | One Mempool sees all your watched addresses and broadcasts |

---

## 6. Explicit non-goals

The following are **not** promised by this wallet today:

- Multisig, PSBT cosigning, hardware wallet export
- Lightning
- Taproot / P2TR
- In-wallet seed backup, restore UI, or cloud backup
- Biometric unlock
- iOS
- Protection against **rooted** device with live unlocked session
- Full Payjoin ecosystem parity with [SatoshiPortal/payjoin](https://github.com/SatoshiPortal/payjoin) (server + WASM + cyphernode)
- In-app RBF fee bump UI (sequences may allow external bump)

---

## 7. Operator checklist (mainnet)

Use this as a quick self-check before holding real value:

1. Enrolled with **StrongBox + YubiKey** (not skip flags) on a physical device.
2. **Mempool URL** set and connection test passes; prefer **your** `.onion` + Tor on.
3. **Phrase** written offline; understand wipe after 10 bad PINs.
4. **Auto-lock** set to a delay you accept.
5. Dry run: receive → refresh → send → confirm activity.
6. APK built and signed by you; sideload from a known path.

---

## 8. Document history

| Date | Change |
|------|--------|
| 2025-11-15 | Initial threat model for mainnet pocket-bitcoin (Phase 5 doc only). |

Update this file when vault layout, Tor rules, or Payjoin behavior changes materially.