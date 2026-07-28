# ProjectX ExcelJS Fork

This public fork is maintained by the ProjectX maintainers for reviewed ExcelJS
archive consumers.

## Base and release

- Upstream: <https://github.com/exceljs/exceljs>
- Upstream base: `v4.4.0`
- Package release: `exceljs@4.4.0-projectx.2`
- Node.js floor: 24

The release updates these runtime dependencies:

- `archiver@8.0.0`
- `unzipper@0.12.5`
- `uuid@11.1.1`

Revision `4.4.0-projectx.1` remains immutable. Revision
`4.4.0-projectx.2` preserves its reviewed writer, StreamBuf, and model-readiness
contracts while using Node's native async iteration for ZIP parser entries.
This prevents one-buffer input completion from hiding parser-buffered entries.

## Changed files

- `package.json`
- `package-lock.json`
- `lib/stream/xlsx/workbook-reader.js`
- `lib/stream/xlsx/workbook-writer.js`
- `lib/utils/stream-buf.js`
- `spec/integration/workbook-xlsx-archive-contract.spec.js`
- `spec/unit/utils/stream-buf.spec.js`
- `PROJECTX-FORK.md`

## Contract checks

Run from this repository with the ProjectX Nix development shell:

```sh
nix develop ../projectx -c npm ci
nix develop ../projectx -c npm run lint
nix develop ../projectx -c npm run test:native
nix develop ../projectx -c npm run test:typescript
nix develop ../projectx -c npm run test:integration -- \
  --grep "XLSX reviewed archive contracts"
nix develop ../projectx -c npm run test:unit -- \
  --grep "returns the destination when piping"
nix develop ../projectx -c npm ls \
  archiver unzipper uuid glob minimatch brace-expansion --all
nix develop ../projectx -c npm audit --omit=dev
```

The verified upstream `v4.4.0` baseline currently has 39 full-lint errors, one
streaming-reader issue-1328 integration failure, and one deprecated
`createInputStream` TypeScript test failure under this environment. Revision
`4.4.0-projectx.2` resolves issue-1328 through the same parser-startup fix, so
that integration test must pass. Release review accepts only the remaining
identical upstream-baseline results; changed files and fork contracts must
remain clean.

## Maintenance

ProjectX maintainers own dependency review, contract validation, and fork
releases. They review dependencies monthly and respond immediately to
high-critical security advisories affecting reviewed runtime consumers.

The patch is intended for submission upstream. Until upstream carries an
equivalent reviewed fix and dependency contract, ProjectX releases use this
maintained fork.

## Immutable release procedure

1. Verify the upstream tag object and peeled commit against the official
   upstream remote.
2. Create a maintenance branch from the verified peeled commit.
3. Apply only reviewed changes and regenerate the package lock.
4. Run every contract, test, dependency-tree, and runtime-audit check above.
5. Review and commit the complete diff.
6. Push the reviewed maintenance branch.
7. Create an annotated release tag on the reviewed commit and push it once.
8. Never move or replace a published release tag; issue a new release instead.
