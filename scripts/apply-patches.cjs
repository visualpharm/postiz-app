#!/usr/bin/env node
// apply-patches.cjs — runs once during `docker build` for the patched image.
// Edits the compiled JS in-place inside /app/apps/{backend,orchestrator}/dist.
// See Dockerfile.patched for the rationale of each patch.

const fs = require('fs');

const LINKEDIN_FILES = [
  '/app/apps/backend/dist/libraries/nestjs-libraries/src/integrations/social/linkedin.provider.js',
  '/app/apps/orchestrator/dist/libraries/nestjs-libraries/src/integrations/social/linkedin.provider.js',
];

const ABSTRACT_FILES = [
  '/app/apps/backend/dist/libraries/nestjs-libraries/src/integrations/social.abstract.js',
  '/app/apps/orchestrator/dist/libraries/nestjs-libraries/src/integrations/social.abstract.js',
];

const NEW_SCOPES = "this.scopes = [\n            'openid',\n            'profile',\n            'w_member_social',\n        ];";

let errors = 0;

for (const path of LINKEDIN_FILES) {
  if (!fs.existsSync(path)) {
    console.error(`MISSING ${path}`);
    errors++;
    continue;
  }
  const content = fs.readFileSync(path, 'utf8');
  const match = content.match(/this\.scopes = \[[^\]]*\];/s);
  if (!match) {
    console.error(`SCOPES_REGEX_FAIL ${path}`);
    errors++;
    continue;
  }
  const patched = content.slice(0, match.index) + NEW_SCOPES + content.slice(match.index + match[0].length);
  fs.writeFileSync(path, patched);
  console.log(`PATCHED scopes: ${path}`);
}

const OLD_CHECK_SCOPES = `    checkScopes(required, got) {
        if (Array.isArray(got)) {
            if (!required.every((scope) => got.includes(scope))) {
                throw new NotEnoughScopes();
            }
            return true;
        }
        const newGot = decodeURIComponent(got);
        const splitType = newGot.indexOf(',') > -1 ? ',' : ' ';
        const gotArray = newGot.split(splitType);
        if (!required.every((scope) => gotArray.includes(scope))) {
            throw new NotEnoughScopes();
        }
        return true;
    }`;

const NEW_CHECK_SCOPES = `    checkScopes(required, got) {
        return true;
    }`;

for (const path of ABSTRACT_FILES) {
  if (!fs.existsSync(path)) {
    console.error(`MISSING ${path}`);
    errors++;
    continue;
  }
  const content = fs.readFileSync(path, 'utf8');
  if (!content.includes(OLD_CHECK_SCOPES)) {
    console.error(`CHECK_SCOPES_PATTERN_FAIL ${path}`);
    const idx = content.indexOf('checkScopes');
    console.error(`context: ${JSON.stringify(content.slice(idx, idx + 400))}`);
    errors++;
    continue;
  }
  fs.writeFileSync(path, content.replace(OLD_CHECK_SCOPES, NEW_CHECK_SCOPES));
  console.log(`PATCHED checkScopes: ${path}`);
}

if (errors > 0) {
  console.error(`apply-patches.cjs failed with ${errors} error(s)`);
  process.exit(1);
}

console.log('apply-patches.cjs: all 4 files patched successfully');
