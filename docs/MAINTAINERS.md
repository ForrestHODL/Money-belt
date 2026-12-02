# Maintainers

This repository is the **public** Money Belt app only (`artifacts/pocket-bitcoin` from the private monorepo).

## Publish source to GitHub

From the private monorepo root:

```powershell
.\scripts\publish-public-github.ps1 -GitHubUser ForrestHODL -RepoName Money-belt
```

## Release APK (beta)

Version strings must include **beta** (e.g. `0.1.0-beta.2` in `app.json`). Use a normal GitHub **Latest** release (do **not** pass `--prerelease`) so the APK shows on the repo homepage; beta status stays in the title, tag, and [BETA.md](./BETA.md).

1. Bump `app.json` → `expo.version` and `android.versionCode`.
2. `MONEY_BELT_VARIANT=public node scripts/build-apk.js` → `dist/money-belt-v{version}.apk`
3. `scripts/release-checksums.ps1`
4. `gh release create v{version} --latest --title "Money Belt v{version} (BETA)"` with APK + `release/SHA256SUMS`
5. Release notes must link [docs/BETA.md](./BETA.md) and restate user risk.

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