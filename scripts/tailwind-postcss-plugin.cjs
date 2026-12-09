const fs = require("node:fs");
const path = require("node:path");

function collectSourceFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractCandidates(srcDir) {
  const candidates = new Set();
  for (const file of collectSourceFiles(srcDir)) {
    const content = fs.readFileSync(file, "utf8");
    const matches = content.match(/[A-Za-z0-9_:\/\-.\[\]%!#()]+/g);
    if (matches) {
      for (const token of matches) {
        candidates.add(token);
      }
    }
  }
  return Array.from(candidates);
}

const plugin = () => ({
  postcssPlugin: "tailwindcss-v4-local",
  async Once(root, { postcss }) {
    const css = root.toString();
    if (!css.includes("tailwindcss")) {
      return;
    }

    const { compile } = await import("tailwindcss");
    const twDir = path.resolve(process.cwd(), "node_modules/tailwindcss");
    const compiled = await compile(css, {
      async loadStylesheet(id, base) {
        if (id === "tailwindcss") {
          const filePath = path.join(twDir, "index.css");
          return {
            path: filePath,
            base: twDir,
            content: fs.readFileSync(filePath, "utf8"),
          };
        }
        if (id.startsWith("tailwindcss/")) {
          const rel = id.slice("tailwindcss/".length);
          const filePath = path.join(
            twDir,
            rel.endsWith(".css") ? rel : `${rel}.css`,
          );
          return {
            path: filePath,
            base: twDir,
            content: fs.readFileSync(filePath, "utf8"),
          };
        }
        const resolved = path.resolve(base, id);
        return {
          path: resolved,
          base: path.dirname(resolved),
          content: fs.readFileSync(resolved, "utf8"),
        };
      },
    });

    const candidates = extractCandidates(path.resolve(process.cwd(), "src"));
    const output = compiled.build(candidates);
    const parsed = postcss.parse(output);
    root.removeAll();
    root.append(parsed.nodes);
  },
});

plugin.postcss = true;

module.exports = plugin;
