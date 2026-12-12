/**
 * Native skeletons are plain blocks. React Native has no `sfShimmer` keyframe,
 * but it does draw `backgroundImage` and `backgroundSize`, and drawing this
 * gradient crashed the Android emulator on the Prices tab. Without the keyframe
 * only the gradient's flat first quarter was ever visible, so nothing is lost.
 */
export const SHIMMER = {} as const;
