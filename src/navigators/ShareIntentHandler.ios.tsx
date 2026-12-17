import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();
export const flushPendingShare = () => undefined;

// iOS document-picker import remains available; a Share extension is future work.
const ShareIntentHandler = () => null;

export default ShareIntentHandler;
