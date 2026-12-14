# Releasing ehlo

1. **InboxSDK app ID.** ehlo's ID is registered and is in `src/gmail/inboxsdk-app-id.ts`. If it
   ever has to change, register another at <https://www.inboxsdk.com/register> with a name of
   5 to 15 characters. `npm run check` fails if the ID is malformed. The ID is committed on
   purpose: see "InboxSDK app ID" in the design spec.
2. **Version.** Set the same version in `manifest.json` and `package.json`.
3. **Checks.** `npm run check` must pass.
4. **Manual checklist.** Run every item in `docs/manual-test.md` against the build you are
   about to publish. Item 30 was settled on 2026-12-14: replies join the same conversation as
   the copy, and `docs/setup.md` says so under "Keeping a copy of what you send". If a later
   run of item 30 shows otherwise, change that sentence.
5. **Changelog.** Move the notes under "Unreleased" in `CHANGELOG.md` to a heading for the
   version, with the date.
6. **Tag.** Commit, then `git tag v<version> && git push origin v<version>`. The Release
   workflow (`.github/workflows/release.yml`) runs every check, stops unless the tag, the
   manifest and the package name the same version, builds `ehlo-<version>.zip`, and publishes
   a GitHub release with the zip and that version's notes from the changelog.
7. **Chrome Web Store.** The first version is submitted by hand: upload the zip from the GitHub
   release in the developer dashboard and fill in the listing from `docs/store-listing.md`,
   with the pictures in `store/images/`. The privacy policy address is
   <https://ehlo.orchurate.com/privacy/>. Once the listing is public, put its address in
   `storeUrl` in `site/config.ts`: the site's install button then reads "Add to Chrome".

   From the second version on, the workflow uploads the same zip and submits it for review by
   itself, once four secrets are set for the repository: `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`
   and `CWS_REFRESH_TOKEN` (the same three as for any other item of the same developer
   account) and `CWS_EXTENSION_ID` (the ID in the address of ehlo's listing). To prove they
   work without publishing anything, run the workflow by hand with "dry run" ticked. The
   secrets live in GitHub's secret store and never in this repository.

The icon is drawn in `assets/icon.svg`. If it changes, run `npm run icons` on a Mac with
Chrome installed and commit the four files it writes to `icons/`.

Anyone can check a published zip against the source: build the tagged commit with
`npm ci && npm run package` and compare the files.

## The website

The site at <https://ehlo.orchurate.com> is built from `site/` and deployed by
`.github/workflows/site.yml` on every push to `main`. `npm run site:serve` shows it locally.

- A new permission or host in `manifest.json` stops the site's build until it has a sentence
  in `site/permissions.ts`.
- A change to the words of `site/privacy.ts` needs a new date in `PRIVACY_UPDATED`.
- The picture shown when the site is shared is drawn in `assets/share.svg`. If it changes, run
  `npm run share-image` on a Mac with Chrome installed and commit `site/static/share.png`.
