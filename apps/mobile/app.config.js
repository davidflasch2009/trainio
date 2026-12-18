// Android tells newer builds from older ones by versionCode: derive it from the version,
// 1.41.3 → 14103, so bumping `version` in app.json is enough.
module.exports = ({ config }) => {
  const [major, minor, patch] = config.version.split(".").map(Number);
  return {
    ...config,
    android: { ...config.android, versionCode: major * 10000 + minor * 100 + patch },
  };
};
