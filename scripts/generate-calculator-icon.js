const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const svgPath = path.join(root, 'assets', 'images', 'calculator-icon.svg');
const outPath = path.join(root, 'assets', 'images', 'icon.png');

function findWorkspaceRoot(projectRoot) {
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

function loadResvg() {
  const roots = [root, findWorkspaceRoot(root)];
  for (const base of roots) {
    const candidate = path.join(base, 'node_modules', '@resvg', 'resvg-js');
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return require(candidate);
    }
  }
  try {
    return require('@resvg/resvg-js');
  } catch {
    throw new Error(
      'Missing @resvg/resvg-js. Install it at the monorepo root or keep assets/images/icon.png checked in.',
    );
  }
}

async function main() {
  if (!fs.existsSync(svgPath)) {
    if (fs.existsSync(outPath)) {
      console.log(`Skipping icon render; using existing ${outPath}`);
      return;
    }
    throw new Error(`Missing ${svgPath}`);
  }

  let Resvg;
  try {
    ({ Resvg } = loadResvg());
  } catch (error) {
    if (fs.existsSync(outPath)) {
      console.warn(String(error));
      console.log(`Using existing ${outPath}`);
      return;
    }
    throw error;
  }

  const svg = fs.readFileSync(svgPath, 'utf8');
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1024 },
    background: '#ffffff',
  });
  const pngBuffer = resvg.render().asPng();
  fs.writeFileSync(outPath, pngBuffer);
  console.log(`Wrote ${outPath} (${pngBuffer.length} bytes)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
