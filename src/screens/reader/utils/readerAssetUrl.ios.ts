// Generated from the upstream assets at build time, not downloaded on the phone.
const assets: Record<
  string,
  string
> = require('../../../generated/ios-reader-assets.json');

export const readerAssetUrl = (file: string): string => assets[file] ?? '';
