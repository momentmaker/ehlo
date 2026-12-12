# ehlo

Send from your own domain in Gmail, through your own Resend account.

In January 2027 Gmail removes "Send mail as" for addresses that Google does not host. ehlo is a
Chrome extension that puts it back: you pick your address in Gmail's compose window, and ehlo
sends the message through your own Resend account.

- No server run by this project.
- No Google sign-in.
- Your Resend key stays in your browser.

**Status:** in development. The Gmail integration is not built yet.

## Development

```
npm install
npm run check    # typecheck, lint, format check, tests
npm run build    # unpacked extension in dist/
```

The design is in `docs/superpowers/specs/2026-12-11-ehlo-design.md`.

## License

MIT
