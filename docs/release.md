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
   <https://ehlo.orchurate.com/privacy/>. The listing has been public since 2026-12-15, and
   its address is `storeUrl` in `site/config.ts`, which the site's install button opens.

   From the second version on, the workflow uploads the same zip and submits it for review by
   itself, once five secrets are set for the repository: `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`
   and `CWS_REFRESH_TOKEN` (the same three as for any other item of the same developer
   account), `CWS_PUBLISHER_ID` (under Publisher, Settings in the developer dashboard) and
   `CWS_EXTENSION_ID` (the ID in the address of ehlo's listing). To prove they
   work without publishing anything, run the workflow by hand with "dry run" ticked. The
   secrets live in GitHub's secret store and never in this repository.

8. **The command.** The same workflow publishes `ehlo-cli` to npm, once the GitHub release is
   out. It takes its version from `package.json`. npm trusts the workflow by its file
   name, `release.yml`, so no token is stored anywhere. This was set up once with
   `npm trust github ehlo-cli --file release.yml --repo momentmaker/ehlo --allow-publish`, and
   has to be done again if the file is renamed. The new command is on npm before the store has
   reviewed the extension, so it has to work with the extension's last version too.

   By hand, if it ever has to be: `npm run build:cli`, then `npm publish` inside `dist-cli/`.
   npm asks for the second factor. The npm package `ehlo` is somebody else's, so no text may
   tell anyone to run or install it: a test looks for that.

   When a version adds a permission, the store takes the upload but not the submission, and the
   workflow ends red. Open the item in the developer dashboard, fill in the reason for the
   permission from `docs/store-listing.md`, and submit it there. Nothing has to be run again.

The icon is drawn in `assets/icon.svg`. If it changes, run `npm run icons` on a Mac with
Chrome installed and commit the four files it writes to `icons/`.

Anyone can check a published zip against the source: build the tagged commit with
`npm ci && npm run package` and compare the files.

## When InboxSDK has a new version

Dependabot opens a pull request when `@inboxsdk/core` has a new version, and the Check workflow
gives it a verdict. A new version is often the first sign that Gmail changed its page, so it is
worth looking at soon. It is never merged unread: the library runs inside Gmail.

1. **Read what changed** in the pull request's release notes.
2. **Look at the checks.** `src/gmail/inboxsdk-hosts.test.ts` fails when the new version names
   a host nobody has looked at. For each one, find out whether the library sends anything
   there. If it does, `rules/block-inboxsdk.json` must cover it before this ships. If it is
   only named in a comment or a message, add it to the test's list of references.
3. **Run the short list** from `docs/manual-test.md` against a build of the pull request,
   instead of every item: 1, 3, 5, 13, 19, 22, 24, 27, 33, 38, 65 and 82. They cover finding
   compose windows, sending, canceling, sending through Gmail, inline and popped-out replies,
   the From list, the sidebar entry, the signature swap, and that nothing reaches the
   library's maker.
4. **Release it** as a patch version, by the steps above.

A Gmail change can also break one of ehlo's own selectors without any new version of the
library. Nothing watches for that but daily use and the issues people open.

## The website

The site at <https://ehlo.orchurate.com> is built from `site/` and deployed by
`.github/workflows/site.yml` on every push to `main`. `npm run site:serve` shows it locally.

- A new permission or host in `manifest.json` stops the site's build until it has a sentence
  in `site/permissions.ts`.
- What `docs/` says is public as soon as it is on `main`. Merge a description of something new
  together with its release, not before.
- A change to the words of `site/privacy.ts` needs a new date in `PRIVACY_UPDATED`.
- The picture shown when the site is shared is drawn in `assets/share.svg`. If it changes, run
  `npm run share-image` on a Mac with Chrome installed and commit `site/static/share.png`.
