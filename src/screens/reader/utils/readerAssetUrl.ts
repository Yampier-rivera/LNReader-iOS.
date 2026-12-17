export const readerAssetUrl = (file: string): string =>
  `${__DEV__ && !file.startsWith('fonts/') ? 'http://localhost:8081/assets' : 'file:///android_asset'}/${file}`;
