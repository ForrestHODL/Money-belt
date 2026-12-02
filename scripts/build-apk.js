const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const javaHome =
  process.env.JAVA_HOME || 'C:\\Program Files\\Android\\Android Studio\\jbr';
const androidHome =
  process.env.ANDROID_HOME ||
  path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');

process.env.JAVA_HOME = javaHome;
process.env.ANDROID_HOME = androidHome;
process.env.ANDROID_SDK_ROOT = androidHome;
process.env.CI = process.env.CI || '1';
process.env.PATH = `${path.join(javaHome, 'bin')}${path.delimiter}${path.join(androidHome, 'platform-tools')}${path.delimiter}${process.env.PATH}`;

/** Metro resolves expo from the pnpm workspace root; link it for release bundling. */
function getMetroMonorepoRoot(projectRoot) {
  let dir = projectRoot;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return projectRoot;
    }
    dir = parent;
  }
}

function ensureWorkspaceExpoLink() {
  const localExpo = path.join(root, 'node_modules', 'expo');
  const workspaceRoot = getMetroMonorepoRoot(root);
  const workspaceModules = path.join(workspaceRoot, 'node_modules');
  const workspaceExpo = path.join(workspaceModules, 'expo');
  if (!fs.existsSync(localExpo)) {
    throw new Error(`Missing expo in ${localExpo}. Run pnpm install from the repo root.`);
  }
  if (workspaceRoot === root) {
    return;
  }
  fs.mkdirSync(workspaceModules, { recursive: true });
  if (fs.existsSync(workspaceExpo)) {
    return;
  }
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(localExpo, workspaceExpo, type);
  console.log(`Linked workspace expo → ${localExpo}`);
}

function removeNativeCxxCaches() {
  const modulesRoot = path.join(root, 'node_modules');
  for (const pkg of ['react-native-worklets', 'react-native-screens', 'react-native-reanimated']) {
    const cxx = path.join(modulesRoot, pkg, 'android', '.cxx');
    if (!fs.existsSync(cxx)) continue;
    fs.rmSync(cxx, { recursive: true, force: true });
    console.log(`Removed ${cxx}`);
  }
}

function parseReactNativeArchitectures() {
  const archArg = process.argv.find((a) => a.startsWith('--arch='));
  if (archArg) {
    return archArg.slice('--arch='.length).trim();
  }
  if (process.env.REACT_NATIVE_ARCHITECTURES) {
    return process.env.REACT_NATIVE_ARCHITECTURES.trim();
  }
  return 'arm64-v8a';
}

/** Windows MAX_PATH breaks RN New Architecture CMake object dirs; shorten paths in generated ninja files. */
function patchWindowsAppCmakeNinja(androidDir, abi) {
  if (process.platform !== 'win32') {
    return null;
  }
  const cxxRoot = path.join(androidDir, 'app', '.cxx', 'RelWithDebInfo');
  if (!fs.existsSync(cxxRoot)) {
    return null;
  }
  const entries = fs.readdirSync(cxxRoot, { withFileTypes: true });
  let ninjaDir = null;
  let newest = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(cxxRoot, entry.name, abi);
    const buildNinja = path.join(candidate, 'build.ninja');
    const rulesNinja = path.join(candidate, 'CMakeFiles', 'rules.ninja');
    if (!fs.existsSync(buildNinja) || !fs.existsSync(rulesNinja)) continue;
    const mtime = fs.statSync(buildNinja).mtimeMs;
    if (mtime >= newest) {
      newest = mtime;
      ninjaDir = candidate;
    }
  }
  if (!ninjaDir) {
    return null;
  }
  const rootUnix = root.replace(/\\/g, '/');
  const cmakeRoot = rootUnix.replace(':', '_/');
  const shorten = (text) => {
    let next = text;
    next = next.replaceAll(`${cmakeRoot}/node_modules`, 'C_/n');
    next = next.replaceAll(`C$:${rootUnix}/node_modules`, 'C$:/n');
    next = next.replaceAll('C_/M/artifacts/pocket-bitcoin/node_modules', 'C_/n');
    next = next.replaceAll('C$:/M/artifacts/pocket-bitcoin/node_modules', 'C$:/n');
    next = next.replaceAll('C_/M/w/node_modules', 'C_/n');
    next = next.replaceAll('C$:/M/w/node_modules', 'C$:/n');
    next = next.replaceAll('C_/n/react-native-gesture-handler', 'C_/g1');
    next = next.replaceAll('C_/g1/common', 'C_/g1/c');
    next = next.replaceAll('C_/g1/shared', 'C_/g1/h');
    next = next.replaceAll('C_/n/react-native-keyboard-controller', 'C_/k1');
    next = next.replaceAll('C_/n/react-native-reanimated', 'C_/r1');
    next = next.replaceAll('C_/n/react-native-safe-area-context', 'C_/s1');
    next = next.replaceAll('C_/n/react-native-screens', 'C_/s2');
    next = next.replaceAll('C_/n/react-native-svg', 'C_/v1');
    return next;
  };
  for (const name of fs.readdirSync(ninjaDir)) {
    if (!name.endsWith('.ninja')) continue;
    const file = path.join(ninjaDir, name);
    const next = shorten(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, next);
  }
  console.log(`Patched Windows CMake ninja paths in ${ninjaDir}`);
  return ninjaDir;
}

function buildWindowsNativeWithNinjaPatch(androidDir, gradlew, reactNativeArchitectures) {
  const archList = reactNativeArchitectures.split(',').map((s) => s.trim()).filter(Boolean);
  const ninja = path.join(androidHome, 'cmake', '3.22.1', 'bin', 'ninja.exe');
  const gradleArchFlag = `-PreactNativeArchitectures=${reactNativeArchitectures}`;

  for (const abi of archList) {
    run(
      gradlew,
      [`:app:configureCMakeRelWithDebInfo[${abi}]`, gradleArchFlag],
      androidDir,
    );
    const ninjaDir = patchWindowsAppCmakeNinja(androidDir, abi);
    if (!ninjaDir) {
      throw new Error(`Could not find app CMake ninja directory for ${abi} after configure.`);
    }
    run(ninja, [
      '-C',
      ninjaDir,
      'appmodules',
      'react_codegen_RNKC',
      'react_codegen_rngesturehandler_codegen',
      'react_codegen_rnscreens',
      'react_codegen_rnsvg',
      'react_codegen_safeareacontext',
    ]);
  }

  const excludeFlags = archList.flatMap((abi) => [
    '-x',
    `:app:configureCMakeRelWithDebInfo[${abi}]`,
    '-x',
    `:app:buildCMakeRelWithDebInfo[${abi}]`,
  ]);
  run(gradlew, ['assembleRelease', gradleArchFlag, ...excludeFlags], androidDir);
}

function ensureFreshAutolinking(androidDir) {
  const jsonPath = path.join(androidDir, 'build', 'generated', 'autolinking', 'autolinking.json');
  if (!fs.existsSync(jsonPath)) return;
  const text = fs.readFileSync(jsonPath, 'utf8');
  const normalizedRoot = root.replace(/\\/g, '\\\\');
  if (!text.includes(normalizedRoot)) {
    fs.rmSync(path.join(androidDir, 'build', 'generated', 'autolinking'), {
      recursive: true,
      force: true,
    });
    console.log('Removed stale autolinking cache (wrong project root).');
  }
}

function run(command, args, cwd = root, envOverrides = {}) {
  console.log(`$ ${command} ${args.join(' ')}`);
  const env = { ...process.env, ...envOverrides };
  if (process.platform === 'win32' && command.includes('gradlew')) {
    delete env.CI;
  }
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env,
    shell: true,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });

run('node', [path.join(__dirname, 'generate-calculator-icon.js')], root);
run('node', [path.join(__dirname, 'sync-android-icons.js')], root);

ensureWorkspaceExpoLink();

if (!fs.existsSync(path.join(root, 'android'))) {
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install']);
}

function syncAndroidVersionFromAppJson() {
  const appGradle = path.join(root, 'android', 'app', 'build.gradle');
  const appJsonPath = path.join(root, 'app.json');
  if (!fs.existsSync(appGradle) || !fs.existsSync(appJsonPath)) {
    return;
  }
  const expo = JSON.parse(fs.readFileSync(appJsonPath, 'utf8')).expo || {};
  const versionName = String(expo.version || '0.0.0');
  const versionCode = expo.android?.versionCode;
  if (versionCode == null) {
    return;
  }
  let gradle = fs.readFileSync(appGradle, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
  fs.writeFileSync(appGradle, gradle);
  console.log(`Synced Android version: ${versionName} (${versionCode})`);
}

syncAndroidVersionFromAppJson();

const reactNativeArchitectures = parseReactNativeArchitectures();
console.log(`Building APK for ABIs: ${reactNativeArchitectures}`);

const gradleProps = path.join(root, 'android', 'gradle.properties');
if (fs.existsSync(gradleProps)) {
  let next = fs.readFileSync(gradleProps, 'utf8');
  const setProp = (key, value) => {
    const re = new RegExp(`^${key}=.*$`, 'm');
    if (re.test(next)) {
      next = next.replace(re, `${key}=${value}`);
    } else {
      next = `${next.trimEnd()}\n${key}=${value}\n`;
    }
  };
  setProp('reactNativeArchitectures', reactNativeArchitectures);
  setProp('newArchEnabled', 'true');
  setProp('org.gradle.parallel', 'false');
  setProp('org.gradle.workers.max', '1');
  fs.writeFileSync(gradleProps, next);
}

process.env.GRADLE_OPTS = '-Dorg.gradle.workers.max=1';

const workspaceRoot = getMetroMonorepoRoot(root);
const workspaceNodeModules = path.join(workspaceRoot, 'node_modules');
if (fs.existsSync(workspaceNodeModules)) {
  process.env.NODE_PATH = [workspaceNodeModules, path.join(root, 'node_modules'), process.env.NODE_PATH]
    .filter(Boolean)
    .join(path.delimiter);
}

removeNativeCxxCaches();

const androidDir = path.join(root, 'android');
ensureFreshAutolinking(androidDir);
const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
if (process.platform === 'win32') {
  buildWindowsNativeWithNinjaPatch(androidDir, gradlew, reactNativeArchitectures);
} else {
  run(
    gradlew,
    ['assembleRelease', `-PreactNativeArchitectures=${reactNativeArchitectures}`],
    androidDir,
  );
}

const apkCandidates = [
  path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
  path.join(
    root,
    'android',
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release-unsigned.apk',
  ),
];
const found = apkCandidates.find((candidate) => fs.existsSync(candidate));
if (!found) {
  console.error('Gradle finished but no APK was found.');
  process.exit(1);
}

const publicBuild =
  process.env.MONEY_BELT_VARIANT === 'public' || process.env.POCKET_BITCOIN_VARIANT === 'public';
const appJsonPath = path.join(root, 'app.json');
const appVersion = (() => {
  try {
    return JSON.parse(fs.readFileSync(appJsonPath, 'utf8')).expo?.version || '0.0.0-beta';
  } catch {
    return '0.0.0-beta';
  }
})();
const apkStem = publicBuild ? `money-belt-v${appVersion}` : 'graphing-calculator';
const apkBasename =
  reactNativeArchitectures === 'arm64-v8a'
    ? `${apkStem}.apk`
    : `${apkStem}-${reactNativeArchitectures.replace(/,/g, '-')}.apk`;
const destination = path.join(distDir, apkBasename);
fs.copyFileSync(found, destination);
console.log(`APK ready: ${destination}`);
