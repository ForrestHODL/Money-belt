import { Redirect, type Href } from 'expo-router';

export default function NetworkRedirect() {
  return <Redirect href={'/(tabs)/settings' as Href} />;
}
