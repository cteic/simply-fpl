import { Image, StyleSheet } from 'react-native';

import cheer from './art/frank-celebrates.webp';
import coach from './art/frank-touchline.webp';
import ground from './art/ground.webp';

const ART = { ground, 'frank-celebrates': cheer, 'frank-touchline': coach };
export function Artwork({ name }: { name: keyof typeof ART }) {
  return (
    <Image
      source={ART[name]}
      resizeMode="cover"
      accessible={false}
      style={[
        StyleSheet.absoluteFill,
        { width: '100%', height: '100%', opacity: name === 'ground' ? 0.41 : 1 },
      ]}
    />
  );
}

export const CONDENSED = 'DMSans-Bold';
