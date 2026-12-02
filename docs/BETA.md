# Money Belt  -  beta software notice

**Read this before you install or hold funds with Money Belt.**

Money Belt is **beta** experimental software. It is **not** audited production wallet software. **You alone** decide whether to use it and **you accept all risk** of loss - including loss of Bitcoin - from bugs, misconfiguration, device compromise, or operator error.

## AI-assisted development

Much of this codebase was written or refactored with **AI coding tools** (e.g. LLM-assisted editors). That speeds development but increases the chance of subtle logic, security, or UX defects that human review may not have caught. Treat every release as **unproven** until **you** validate it for your threat model.

## What beta means here

| Expect | Do not expect |
|--------|----------------|
| Mainnet-capable wallet behavior | Bank-grade reliability or insurance |
| Open source you can build yourself | A warrantied or professionally audited product |
| Security fixes when reported | Immediate patches or liability from maintainers |
| Honest [threat model](./THREAT_MODEL.md) limits | Protection beyond those limits |

## Your responsibilities

1. **Use only amounts you can afford to lose** while testing.
2. **Maintain your own offline backup** of the BIP39 phrase; the app does not replace backups.
3. **Run your own Mempool backend** you trust, or accept what your operator can see.
4. **Verify APK downloads** ([VERIFY_DOWNLOAD.md](./VERIFY_DOWNLOAD.md)) and prefer **building from source** when you can.
5. **Understand auto-wipe and session limits** (wrong PINs, 15-minute unlock cap, auto-lock).

## Releases

All [GitHub releases](https://github.com/ForrestHODL/Money-belt/releases) are **pre-release / beta** until this notice is removed and the project explicitly announces a stable channel. Version tags use **`-beta`** semantics (e.g. `v0.1.0-beta.1`).

## License

MIT license disclaims warranties - see [LICENSE](../LICENSE). This notice restates that in plain language for wallet users.