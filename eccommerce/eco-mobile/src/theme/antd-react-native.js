/**
 * Ant Design (React Native) renders <Text> and <TextInput> straight from 'react-native'
 * and has no font-family token. metro.config.js resolves antd's `react-native` import to
 * this module so antd components render in Poppins, with fontWeight mapped to the right
 * face. Every other export is the real react-native, read lazily through the proxy.
 */
const ReactNative = require('react-native');
const { BrandText, BrandTextInput } = require('../components/ui/brand-text');

module.exports = new Proxy(ReactNative, {
  get(target, property) {
    if (property === 'Text') return BrandText;
    if (property === 'TextInput') return BrandTextInput;
    return target[property];
  },
});
