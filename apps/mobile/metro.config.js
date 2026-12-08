/* eslint-disable @typescript-eslint/no-require-imports -- Metro loads this CommonJS configuration. */
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../../lib")];
module.exports = config;
