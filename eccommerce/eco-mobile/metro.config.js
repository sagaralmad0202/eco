const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ignore native build folders from file watcher to prevent reload loops
config.resolver.blockList = [
  /.*\/ios\/build\/.*/,
  /.*\/ios\/Pods\/.*/,
  /.*\/android\/build\/.*/,
  /.*\/android\/app\/build\/.*/,
];

module.exports = config;
