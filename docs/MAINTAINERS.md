# Maintainers

This repository is the **public** Money Belt app only (`artifacts/pocket-bitcoin` from the private monorepo).

## Publish source to GitHub

From the private monorepo root:

```powershell
.\scripts\publish-public-github.ps1 -GitHubUser ForrestHODL -RepoName Money-belt
```

## Release APK

1. `MONEY_BELT_VARIANT=public node scripts/build-apk.js`
2. `scripts/release-checksums.ps1`
3. `gh release create` with APK + `release/SHA256SUMS`

See [VERIFY_DOWNLOAD.md](./VERIFY_DOWNLOAD.md).

## Security disclosures

1. On the GitHub repo, enable **Private vulnerability reporting**: **Settings → Security → Private vulnerability reporting** (so the button in [SECURITY.md](../SECURITY.md) works for reporters).
2. Triage incoming **Security advisories**; reproduce on a test wallet only.
3. Fix on `main`, publish with `publish-public-github.ps1`, tag release + SHA256SUMS if the fix affects shipped APKs.
4. Publish the GitHub advisory (credit reporter if agreed); link the fixing commit or release.

## Do not commit

- `node_modules/`, `android/`, `.expo/`, `dist/*.apk`
- Signing keys (`.jks`, `.keystore`)
- Vault or seed material (device-only)