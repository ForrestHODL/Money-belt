const path = require('path');
const fs = require('fs');
const { getDefaultConfig } = require('expo/metro-config');

function findWorkspaceRoot(start) {
  let dir = start;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return start;
    }
    dir = parent;
  }
}

const projectRoot = __dirname;
const workspaceRoot = findWorkspaceRoot(projectRoot);

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.join(projectRoot, 'node_modules'),
  path.join(workspaceRoot, 'node_modules'),
];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  buffer: require.resolve('buffer'),
};

for (const pkg of ['whatwg-fetch', 'regenerator-runtime']) {
  try {
    config.resolver.extraNodeModules[pkg] = path.dirname(
      require.resolve(`${pkg}/package.json`, { paths: [projectRoot, workspaceRoot] }),
    );
  } catch {
    // optional; pnpm may hoist these only at the workspace root
  }
}

module.exports = config;
