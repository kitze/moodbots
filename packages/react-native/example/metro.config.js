const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

// The package and the core come from this repository; everything they import, from this app.
const repository = path.resolve(__dirname, '../../..');
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.join(repository, 'packages'), path.join(repository, 'tools')];
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;
config.resolver.extraNodeModules = {
  '@bot-avatar/react-native': path.join(repository, 'packages/react-native'),
  'open-bot-avatar': path.join(repository, 'packages/core'),
};
module.exports = config;
