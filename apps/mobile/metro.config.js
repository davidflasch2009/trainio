// Expo's defaults find the pnpm workspace, so @trainio/core is bundled from its source.
const { getDefaultConfig } = require("expo/metro-config");

module.exports = getDefaultConfig(__dirname);
