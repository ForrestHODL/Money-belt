import Constants from 'expo-constants';

const expo = Constants.expoConfig;

export const APP_VERSION = expo?.version ?? '0.0.0';

export const IS_PUBLIC_MONEY_BELT_BUILD = expo?.android?.package === 'io.moneybelt.wallet';