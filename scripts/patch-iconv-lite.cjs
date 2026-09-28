const fs = require('fs');
const path = require('path');

const targetPkg = path.join(__dirname, '..', 'node_modules', 'iconv-lite', 'package.json');

if (fs.existsSync(targetPkg)) {
  try {
    const raw = fs.readFileSync(targetPkg, 'utf8');
    const json = JSON.parse(raw);
    if (json.browser) {
      delete json.browser;
      fs.writeFileSync(targetPkg, JSON.stringify(json, null, 4) + '\n', 'utf8');
      console.log('[patch-iconv-lite] Successfully removed "browser" field from iconv-lite/package.json (fixes Cloudflare Workers require_streams crash)');
    } else {
      console.log('[patch-iconv-lite] iconv-lite/package.json already patched.');
    }
  } catch (err) {
    console.error('[patch-iconv-lite] Error patching iconv-lite:', err);
  }
} else {
  console.log('[patch-iconv-lite] iconv-lite not found in node_modules, skipping.');
}
