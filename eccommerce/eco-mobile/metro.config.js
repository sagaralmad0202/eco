const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ignore native build folders from file watcher to prevent reload loops
config.resolver.blockList = [
  /.*\/ios\/build\/.*/,
  /.*\/ios\/Pods\/.*/,
  /.*\/android\/build\/.*/,
  /.*\/android\/app\/build\/.*/,
];

// Alias legacy react-native-gesture-handler subpaths for @ant-design/react-native compatibility with RNGH v3
const gestureHandlerAliases = {
  'react-native-gesture-handler/DrawerLayout': 'react-native-gesture-handler/ReanimatedDrawerLayout',
  'react-native-gesture-handler/Swipeable': 'react-native-gesture-handler/ReanimatedSwipeable',
};

// Ant Design has no font-family token. Its own `react-native` import resolves to a thin
// proxy whose Text/TextInput render in the brand typeface (see src/theme/antd-react-native.js).
const ANTD_PACKAGE_DIR = `${path.sep}@ant-design${path.sep}react-native${path.sep}`;
const ANTD_REACT_NATIVE = path.resolve(__dirname, 'src/theme/antd-react-native.js');

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native' && context.originModulePath.includes(ANTD_PACKAGE_DIR)) {
    return { type: 'sourceFile', filePath: ANTD_REACT_NATIVE };
  }
  const target = gestureHandlerAliases[moduleName];
  if (target) {
    return context.resolveRequest(context, target, platform);
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;

