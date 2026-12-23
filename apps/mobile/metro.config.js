// Expo's defaults find the pnpm workspace, so @trainio/core is bundled from its source.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// The web app, built into one file by `pnpm page`.
config.resolver.assetExts.push("html");
module.exports = config;
