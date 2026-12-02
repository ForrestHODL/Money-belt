# Personal (local) vs Money Belt (public GitHub)

## Personal wallet — local only

Your **personal** build (`com.graphingcalc.tools`) lives in the full monorepo on disk. **Do not push it to GitHub.**

| Item | Where |
|------|--------|
| Source | `Personal-Bitcoin-Wallet/` on your machine |
| Git | Local `main` + optional **gitsafe-backup** (or another private backup), no `github.com` remote for the monorepo |
| APK | Your signing key, package `com.graphingcalc.tools` |

**Freeze a snapshot offline** (recommended periodically):

```powershell
cd Personal-Bitcoin-Wallet
git add -A
git commit -m "Personal snapshot"
git tag personal-snapshot-YYYY-MM-DD
git bundle create $env:USERPROFILE\personal-bitcoin-wallet.bundle --all
```

Keep the `.bundle` on an external drive or encrypted backup — not on public GitHub.

## Money Belt — public GitHub only

| Item | Value |
|------|--------|
| Repo | [github.com/ForrestHODL/Money-belt](https://github.com/ForrestHODL/Money-belt) |
| Root | Contents of `artifacts/pocket-bitcoin/` only |
| OSS APK package | `io.moneybelt.wallet` with `MONEY_BELT_VARIANT=public` |

### Publish updates

From monorepo root (PowerShell):

```powershell
.\scripts\publish-public-github.ps1 -GitHubUser ForrestHODL -RepoName Money-belt
```

## What never goes to GitHub

- The **parent monorepo** (Replit workspace, other artifacts)
- `.env`, `*.jks`, `*.apk`, signing keys
- `.cursor/`, `.agents/`
- Vault / seed data (on phone only)

## Workflow

1. Develop in the **local** monorepo; commit locally and/or to **gitsafe-backup**.
2. When ready to share source, run **`publish-public-github.ps1`** — only the Money Belt tree is pushed.