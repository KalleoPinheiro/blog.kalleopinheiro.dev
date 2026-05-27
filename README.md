This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

### Prerequisites

This project uses **pnpm** as the exclusive package manager. If you don't have pnpm installed:

```bash
npm install -g pnpm@8
# or: brew install pnpm (macOS)
# or: choco install pnpm (Windows)
```

Verify installation: `pnpm --version` (should show v8.x or later)

### Setup & Running

1. **Install dependencies**:
   ```bash
   pnpm install
   ```

2. **Run the development server**:
   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

3. **Available scripts**:
   ```bash
   pnpm build      # Build for production
   pnpm start      # Start production server
   pnpm lint       # Check code with Biome
   pnpm format     # Auto-format code with Biome
   ```

**Note**: This project uses pnpm exclusively. Do not use `npm install`, `yarn install`, or `bun install`.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Managing Dependencies

Use pnpm for all dependency management:

```bash
pnpm add package-name           # Add production dependency
pnpm add -D package-name        # Add dev dependency
pnpm remove package-name        # Remove dependency
pnpm update                     # Update all dependencies
```

After any dependency changes, commit the updated `pnpm-lock.yaml` file:

```bash
git add pnpm-lock.yaml package.json
git commit -m "chore: update dependencies"
```

For more details, see the [pnpm quickstart guide](specs/003-configure-pnpm/quickstart.md).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Troubleshooting

**pnpm command not found**:
- Install pnpm globally: `npm install -g pnpm@8`
- Verify: `pnpm --version`

**Dependencies not installing**:
- Clear and reinstall: `rm -rf node_modules pnpm-lock.yaml && pnpm install`
- Check for disk space and network connectivity

**Scripts not working**:
- Verify you're using pnpm: `pnpm dev` (not `npm run dev`)
- Check that dependencies installed: `pnpm ls`

**Lockfile conflicts**:
- Always use pnpm for dependency changes
- Never manually edit `pnpm-lock.yaml`
- After pulling changes: `pnpm install`

For more detailed troubleshooting, see the [pnpm quickstart guide](specs/003-configure-pnpm/quickstart.md).

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
