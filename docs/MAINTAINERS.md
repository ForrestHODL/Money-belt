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

## Do not commit

- `node_modules/`, `android/`, `.expo/`, `dist/*.apk`
- Signing keys (`.jks`, `.keystore`)
- Vault or seed material (device-only)