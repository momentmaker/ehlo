# Releasing ehlo

1. **InboxSDK app ID.** ehlo's ID is registered and is in `src/gmail/inboxsdk-app-id.ts`. If it
   ever has to change, register another at <https://www.inboxsdk.com/register> with a name of
   5 to 15 characters. `npm run check` fails if the ID is malformed. The ID is committed on
   purpose: see "InboxSDK app ID" in the design spec.
2. **Version.** Set the same version in `manifest.json` and `package.json`.
3. **Checks.** `npm run check` must pass.
4. **Manual checklist.** Run every item in `docs/manual-test.md` against the build you are
   about to publish. Item 30 decides one sentence in `docs/setup.md`. Under "Keeping a copy
   of what you send", after "The copy arrives in the same mailbox as the rest of your mail.", add whichever is true:
   - "Replies you receive join the same conversation as the copy."
   - "Replies you receive appear as a separate conversation, so search for the subject to see
     both."
5. **Package.** `npm run package` writes `ehlo-<version>.zip`.
6. **Publish.** Tag the commit `v<version>` and attach the zip to a GitHub release.
7. **Chrome Web Store.** Upload the same zip. The store listing uses `icons/icon-128.png` and needs a privacy disclosure: the text under "What leaves your browser" in `docs/setup.md` is the disclosure.
   The privacy policy address the listing asks for is <https://ehlo.orchurate.com/privacy/>.
   Once the listing is public, put its address in `storeUrl` in `site/config.ts`: the site's
   install button then reads "Add to Chrome" and opens the store.
   Publishing credentials belong in the CI provider's secret store, never in this repository.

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
