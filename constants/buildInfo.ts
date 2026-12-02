import Constants from 'expo-constants';

const expo = Constants.expoConfig;

export const APP_VERSION = expo?.version ?? '0.0.0-beta';

export const IS_PUBLIC_MONEY_BELT_BUILD = expo?.android?.package === 'io.moneybelt.wallet';

export const BETA_DISCLOSURE_SHORT =
  'Money Belt is beta software built with AI-assisted development. You accept all risk of loss. Use only funds you can afford to lose.';

export const IS_BETA_BUILD = APP_VERSION.includes('beta') || IS_PUBLIC_MONEY_BELT_BUILD;