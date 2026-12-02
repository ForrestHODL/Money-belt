# Maintainers

This repository is the **public** Money Belt app only (`artifacts/pocket-bitcoin` from the private monorepo).

## Publish source to GitHub

From the private monorepo root:

```powershell
.\scripts\publish-public-github.ps1 -GitHubUser ForrestHODL -RepoName Money-belt
```

## Release APK (beta)

Version strings must include **beta** (e.g. `0.1.0-beta.3` in `app.json`). Use a normal GitHub **Latest** release (do **not** pass `--prerelease`) so the APK shows on the repo homepage under **Releases**, not only under **Tags**. Beta status stays in the title, tag, and [BETA.md](./BETA.md).

### Do not create tags manually

Pushing a git tag alone (`git tag` + `git push origin v…`) creates a **tag** but **not** a GitHub **Release** (no APK on the Releases page). Always use:

```powershell
.\scripts\create-github-release.ps1 -VersionTag v0.1.0-beta.3
```

That runs `gh release create … --latest` (never `--prerelease`).

### Steps

1. Bump `app.json` → `expo.version` and `android.versionCode`.
2. Personal APK: `node scripts/build-apk.js` → `dist/graphing-calculator.apk`
3. Public filename: copy/rename to `dist/money-belt-v{version}.apk` (same `com.graphingcalc.tools` build is OK)
4. `scripts/release-checksums.ps1` → `release/SHA256SUMS`
5. `.\scripts\publish-public-github.ps1` (source only)
6. `.\scripts\create-github-release.ps1 -VersionTag v{version}`
7. Release notes in `docs/releases/v{version}.md` must link [BETA.md](./BETA.md).

### If a version appears under Tags only

```powershell
gh release view v0.1.0-beta.X --repo ForrestHODL/Money-belt   # 404 = no release
gh release create v0.1.0-beta.X --repo ForrestHODL/Money-belt --verify-tag --latest --title "..." --notes-file ... dist\....apk release\SHA256SUMS
gh release edit v0.1.0-beta.X --repo ForrestHODL/Money-belt --prerelease=false --latest
```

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