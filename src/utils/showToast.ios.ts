import { Alert } from 'react-native';

// Temporary visible feedback until the in-app iOS snackbar is implemented.
export const showToast = (...message: string[]) => {
  Alert.alert('LNReader', message.join(' '));
};
