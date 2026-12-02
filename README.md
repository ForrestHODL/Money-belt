# Money Belt

Open-source Android mainnet Bitcoin wallet: calculator disguise, StrongBox + YubiKey PIV vault, your own Mempool backend, optional Tor for `.onion` hosts, Stonewall sends.

Your **personal** install (private repo) uses package `com.graphingcalc.tools`. This **Money Belt** build uses `io.moneybelt.wallet` so both APKs can coexist — see [docs/REPOS.md](./docs/REPOS.md).

## Requirements

- Node.js 22+ (LTS recommended)
- Android SDK for release builds
- Physical Android phone with StrongBox + YubiKey 5 NFC for full enrollment

## Develop

```bash
npm install
npx expo start
```

## Typecheck

```bash
npx tsc --noEmit
```

## Money Belt release APK

```bash
set MONEY_BELT_VARIANT=public
node scripts/build-apk.js
```

(`POCKET_BITCOIN_VARIANT=public` is also accepted.)

## Security

See [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md). This software does not custody funds on a server; backup your BIP39 phrase.

## License

MIT — see [LICENSE](./LICENSE).