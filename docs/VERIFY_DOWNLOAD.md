# Verify a beta release APK

> Money Belt releases are **beta / pre-release**. Verifying the hash does not prove the software is safe - only that the file matches what the maintainer published. See [BETA.md](./BETA.md).

Each [GitHub release](https://github.com/ForrestHODL/Money-belt/releases) (beta version tags) ships a **SHA-256** hash in the release notes and in [`release/SHA256SUMS`](../release/SHA256SUMS) on `main`.

Compare your downloaded file to the published hash **before** you install. That catches corrupted downloads and trivial file swaps. It does **not** replace code signing - you still trust this repository and the release publisher.

## v0.1.0-beta.4 (current)

| File | SHA-256 |
|------|---------|
| `money-belt-v0.1.0-beta.4.apk` | `bf5390d664bbbb9d91323566e89ba2cac40328329f5e97d273c56eb9bcb63b42` |

## v0.1.0-beta.3

| File | SHA-256 |
|------|---------|
| `money-belt-v0.1.0-beta.3.apk` | `756cffa68b8e9dc6f659f6832cb8df621f5ac9979926e07f4fbd0fdfcfecdd5b` |

## v0.1.0-beta.2

| File | SHA-256 |
|------|---------|
| `money-belt-v0.1.0-beta.2.apk` | `cf4b29a9f259dc839767972ee6751acfa03870a9b10add3314bcc4565bb11eae` |

## v0.1.0-beta.1

| File | SHA-256 |
|------|---------|
| `money-belt-v0.1.0-beta.1.apk` | `a6df912f5aa60945ef81424b97bea77a9c8df4db42879c18b09ec617d99b3ebb` |

## Windows (PowerShell)

```powershell
(Get-FileHash .\money-belt-v0.1.0-beta.4.apk -Algorithm SHA256).Hash.ToLower()
```

The output must match the table for your downloaded version exactly.

## Linux / macOS / WSL

```bash
sha256sum money-belt-v0.1.0-beta.1.apk
```

Or, from a clone of this repo:

```bash
cd release
sha256sum -c SHA256SUMS
```

(Comments and blank lines in `SHA256SUMS` are ignored by GNU `sha256sum -c` only if you use a clean two-column line; for comment-heavy files, compare manually.)

## Android (Termux)

```bash
sha256sum ~/storage/downloads/money-belt-v0.1.0-beta.1.apk
```

## Maintainers

After building `dist/*.apk`:

```powershell
.\scripts\release-checksums.ps1
```

Update `release/SHA256SUMS`, publish to GitHub, and attach the same file to the release.