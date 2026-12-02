# Security policy

> **Beta software.** Money Belt is **pre-release**, **AI-assisted**, and **not audited**. Users are responsible for their own security decisions and any loss of funds. See [docs/BETA.md](docs/BETA.md).

Money Belt holds real Bitcoin on Android. If you find a vulnerability in **this repository or official beta release APKs**, please report it **privately** so users can patch before details are public.

## Supported versions

| Version | Support |
|---------|---------|
| [Latest GitHub **beta** release](https://github.com/ForrestHODL/Money-belt/releases/latest) | Security fixes when feasible (all releases are pre-release) |
| Older beta tags | Best effort only; upgrade to latest |
| Source builds from `main` | Unstable; treat as development snapshots |
Fixes are shipped as **source commits on `main`** and, when applicable, **new release APKs** with updated [`release/SHA256SUMS`](release/SHA256SUMS).

## How to report (preferred)

**Do not** open a public GitHub issue for exploitable security bugs.

1. Open a **private security advisory** on GitHub:  
   **[Report a vulnerability](https://github.com/ForrestHODL/Money-belt/security/advisories/new)**  
   (Repo → **Security** → **Advisories** → **Report a vulnerability**.)

2. If GitHub’s private reporting is unavailable, open a **draft** advisory and invite maintainers, or contact the repo owner via GitHub with minimal details and ask for a private channel.

We do not publish a separate security email; GitHub Security Advisories are the canonical intake path.

## What to include

Help us reproduce and fix quickly:

- Affected **version** (release tag, APK hash, or commit SHA)
- **Platform** (Android version, device, StrongBox / YubiKey if relevant)
- **Impact** (what an attacker gains, funds at risk, data exposed)
- **Steps to reproduce** (minimal, ordered)
- **Proof of concept** (code, logs, screenshots)  -  avoid live mainnet exploitation beyond what is needed to demonstrate the issue
- Your **preferred credit** name/handle (or request anonymity)

## What we treat as in scope

- Money Belt app code in this repo (vault, unlock, send, Tor/Mempool client, native modules)
- **Official** APKs attached to [Money-belt releases](https://github.com/ForrestHODL/Money-belt/releases) on this repo
- Supply-chain issues in **declared** dependencies that affect shipped behavior (with a concrete exploit path)

## Out of scope

- Your **Mempool** or Esplora backend (self-hosted or third-party)
- **YubiKey** firmware, Android OS, or OEM StrongBox implementation bugs (report to those vendors; tell us only if Money Belt misuses the API)
- Lost or leaked **recovery phrases**, weak PINs, or physical device theft with an **unlocked** wallet
- Social engineering, phishing, or fake APKs not published on this repository
- Denial-of-service against your own infrastructure without a wallet code flaw
- Theoretical issues with no practical impact on mainnet funds or vault confidentiality

See also [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for design limits (not a bug bounty scope document).

## Our process

| Stage | Target |
|-------|--------|
| Acknowledgment | Within **5 business days** |
| Initial triage | Within **14 days** (severity, scope, reproduce) |
| Fix or mitigation | Depends on severity; critical wallet issues prioritized |
| Disclosure | Coordinated with reporter when possible; **CVE / GitHub advisory** when appropriate |

We may ask for clarifications or a revised PoC. If we determine the report is invalid or out of scope, we will say so with a short rationale.

## Safe harbor

We support **good-faith** security research on **your own** devices and wallets, against **official** builds or your own builds from this source, without:

- Accessing other users’ funds or data
- Degrading Mempool or public services you do not operate
- Extorting or threatening users

Researchers who follow this policy and give us reasonable time to fix before public disclosure will not be asked to pursue legal action by the project maintainers for that research. This is not a formal bug bounty and **does not** bind third parties (GitHub, app stores, etc.).

## Recognition

We credit reporters in release notes or the GitHub advisory **unless you opt out**. There is **no** guaranteed monetary reward.

## Maintainer notes

See [docs/MAINTAINERS.md](docs/MAINTAINERS.md#security-disclosures) for handling advisories after they arrive.