# Verify a release APK

Each [GitHub release](https://github.com/ForrestHODL/Money-belt/releases) ships a **SHA-256** hash in the release notes and in [`release/SHA256SUMS`](../release/SHA256SUMS) on `main`.

Compare your downloaded file to the published hash **before** you install. That catches corrupted downloads and trivial file swaps. It does **not** replace code signing—you still trust this repository and the release publisher.

## v1.0.0

| File | SHA-256 |
|------|---------|
| `money-belt-v1.0.0.apk` | `a6df912f5aa60945ef81424b97bea77a9c8df4db42879c18b09ec617d99b3ebb` |

## Windows (PowerShell)

```powershell
(Get-FileHash .\money-belt-v1.0.0.apk -Algorithm SHA256).Hash.ToLower()
```

The output must match the table above exactly.

## Linux / macOS / WSL

```bash
sha256sum money-belt-v1.0.0.apk
```

Or, from a clone of this repo:

```bash
cd release
sha256sum -c SHA256SUMS
```

(Comments and blank lines in `SHA256SUMS` are ignored by GNU `sha256sum -c` only if you use a clean two-column line; for comment-heavy files, compare manually.)

## Android (Termux)

```bash
sha256sum ~/storage/downloads/money-belt-v1.0.0.apk
```

## Maintainers

After building `dist/*.apk`:

```powershell
.\scripts\release-checksums.ps1
```

Update `release/SHA256SUMS`, publish to GitHub, and attach the same file to the release.