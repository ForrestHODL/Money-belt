import { Redirect, type Href } from 'expo-router';

export default function SecurityRedirect() {
  return <Redirect href={'/(tabs)/settings' as Href} />;
}
