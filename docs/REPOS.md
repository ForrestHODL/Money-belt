# Personal vs public GitHub repos

Use **two repositories**. Do not publish the personal monorepo to a public remote.

## GitHub “Add .gitignore” when creating a repo?

Choose **No .gitignore**. This project already ships `.gitignore` files tuned for Expo/React Native. Picking Node or another template duplicates or conflicts with them.

Same for **license on create**: you can pick **MIT** on the public repo or add `LICENSE` from this tree on first push (already in `artifacts/pocket-bitcoin/LICENSE`).

## Repo 1 — Private (your wallet)

| Setting | Value |
|--------|--------|
| Name | e.g. `personal-bitcoin-wallet` |
| Visibility | **Private** |
| Root | Whole monorepo (`Personal-Bitcoin-Wallet/`) |
| Default package | `com.graphingcalc.tools` (no env var) |

**Remotes example**

```text
gitsafe-backup   → existing backup (keep)
origin           → github.com:YOU/personal-bitcoin-wallet.git (private)
```

After first commit on `main`, freeze a snapshot:

```bash
git tag personal-snapshot-$(date +%Y-%m-%d)
git bundle create ~/personal-bitcoin-wallet.bundle --all
```

## Repo 2 — Public (open source)

| Setting | Value |
|--------|--------|
| Name | `Money-belt` |
| Visibility | **Public** |
| Root | **Contents of** `artifacts/pocket-bitcoin/` only (not the parent monorepo) |
| Android package | `io.moneybelt.wallet` when built with `MONEY_BELT_VARIANT=public` |

### Publish public tree (from monorepo root)

PowerShell:

```powershell
.\scripts\publish-public-github.ps1 -GitHubUser YOUR_GITHUB_USERNAME -RepoName pocket-bitcoin
```

Or manual subtree (git bash):

```bash
git subtree split --prefix=artifacts/pocket-bitcoin -b public-pocket-bitcoin
git push https://github.com/YOU/pocket-bitcoin.git public-pocket-bitcoin:main
```

## What never goes to GitHub

- `.env`, `*.jks`, `*.apk`, signing keys
- `.cursor/`, `.agents/` (ignored at monorepo root)
- Vault data (lives on phone only)

## Syncing changes

1. Develop in the **private** monorepo.
2. Re-run `publish-public-github.ps1` or `git subtree push` when you want a public release.
3. Personal-only secrets stay out of commits; public repo only gets `artifacts/pocket-bitcoin`.