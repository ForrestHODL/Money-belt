import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Personal build (default): com.graphingcalc.tools  -  private repo APK.
 * Money Belt (public OSS): set MONEY_BELT_VARIANT=public → io.moneybelt.wallet (side-by-side).
 */
const PUBLIC_ANDROID_PACKAGE = 'io.moneybelt.wallet';
const PERSONAL_ANDROID_PACKAGE = 'com.graphingcalc.tools';

function isPublicMoneyBeltBuild(): boolean {
  return (
    process.env.MONEY_BELT_VARIANT === 'public' || process.env.POCKET_BITCOIN_VARIANT === 'public'
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = isPublicMoneyBeltBuild() ? 'public' : 'personal';
  const androidPackage =
    variant === 'public' ? PUBLIC_ANDROID_PACKAGE : PERSONAL_ANDROID_PACKAGE;

  const name = config.name ?? 'Graphing Calculator';
  const slug = variant === 'public' ? 'money-belt' : (config.slug ?? 'graphing-calculator');

  return {
    ...config,
    name,
    slug,
    android: {
      ...config.android,
      package: androidPackage,
    },
  };
};