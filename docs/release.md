# Releasing ehlo

1. **InboxSDK app ID.** Before the first public release, register a production ID at
   <https://www.inboxsdk.com/register> with a name of 5 to 15 characters, and put it in
   `src/gmail/inboxsdk-app-id.ts`. `npm run check` fails if the ID is malformed. The ID is
   committed on purpose: see "InboxSDK app ID" in the design spec.
2. **Version.** Set the same version in `manifest.json` and `package.json`.
3. **Checks.** `npm run check` must pass.
4. **Manual checklist.** Run every item in `docs/manual-test.md` against the build you are
   about to publish. Item 30 decides one sentence in `docs/setup.md`. Under "Keeping a copy
   of what you send", after "The copy arrives in your inbox.", add whichever is true:
   - "Replies you receive join the same conversation as the copy."
   - "Replies you receive appear as a separate conversation, so search for the subject to see
     both."
5. **Package.** `npm run package` writes `ehlo-<version>.zip`.
6. **Publish.** Tag the commit `v<version>` and attach the zip to a GitHub release.
7. **Chrome Web Store.** Upload the same zip. The store needs a 128-pixel icon and a privacy
   disclosure: the text under "What leaves your browser" in `docs/setup.md` is the disclosure.
   Publishing credentials belong in the CI provider's secret store, never in this repository.

Anyone can check a published zip against the source: build the tagged commit with
`npm ci && npm run package` and compare the files.
