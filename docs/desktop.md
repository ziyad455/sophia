# Desktop development and release

Use Node.js 24, npm, stable Rust with rustfmt and Clippy, and the [Tauri development prerequisites](https://v2.tauri.app/start/prerequisites/). Windows needs MSVC C++ Build Tools, the Windows SDK and WebView2. On Ubuntu use the following developer setup.

```sh
sudo apt-get update
sudo apt-get install build-essential curl file pkg-config libssl-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf rpm
```

Run from the project root on the target architecture.

```sh
npm ci
npm ci --prefix frontend
npm run dev
```

The Vite development URL belongs to Tauri. Use a separate OS test account. The permanent identity also applies to development builds, so an existing profile could otherwise be opened.

```sh
npm run check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --locked --all-targets -- -D warnings
node scripts/release.mjs
```

For a local unsigned build, choose the command for the current host. Packages go under src-tauri/target/release/bundle. Build all Linux formats together so Tauri patches each package type during one invocation.

```sh
npm run build -- --bundles deb,rpm,appimage
npm run build -- --bundles nsis
```

Tauri uses the [embedded WebView2 bootstrapper](https://v2.tauri.app/distribute/windows-installer/) and per-user NSIS. Debian and RPM users update through their system installer. Verify the actual desktop integration and dependency resolution before release.

## Version and release controls

Root package.json is authoritative. Tauri reads it directly. Use npm version with --no-git-tag-version to synchronize Cargo.toml, Cargo.lock and the npm lockfile. The frontend is an internal package. Use patch for fixes, minor for compatible features and major for breaking changes. Record changes in CHANGELOG.md. The initial version is already 1.0.0.

```sh
npm version 1.0.0 --allow-same-version --no-git-tag-version
node scripts/release.mjs
npm run check
```

### Signing and update checks

Follow the [official Tauri updater guide](https://v2.tauri.app/plugin/updater/). Generate the permanent pair once on a trusted machine, outside the checkout. Protect the private file with a strong password, restrict access, and keep an encrypted offline backup and separately recoverable password. Losing the key prevents the normal signed upgrade path.

```sh
npm run tauri -- signer generate -w "$HOME/.sophia-updater.key"
```

Store the public file contents in the repository Actions variable SOPHIA_UPDATER_PUBLIC_KEY. Store the private file contents and password as Actions secrets TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD. Protect version tags and restrict who can change the signing workflow. Never print the private key or put it in a repository file. The tag job generates an ignored Tauri overlay from the public key and enables signed updater artifacts. For a local signing rehearsal set the same environment variables using a disposable key in a disposable checkout.

```sh
node scripts/signing-config.mjs
npm run build -- --config src-tauri/release.json --bundles deb,rpm,appimage
```

For Windows substitute nsis. Without a public key the application skips updater initialization. Release builds fetch latest.json from the stable GitHub Releases endpoint. The plugin checks the downloaded package signature with the embedded key before installation. Metadata comes over HTTPS. Verify that a modified package fails and a valid upgrade preserves both library slots. There is no fallback to unsigned updates.

Windows Authenticode signing is separate. SignPath Foundation eligibility, application and approval are pending with the maintainer. If accepted, submit the reviewed NSIS artifact through SignPath, retrieve the signed executable, verify the publisher, then regenerate its Tauri signature and checksums over the final bytes. Do not replace an already signed updater payload without re-signing.

### Draft only

After reviewing and committing a tested revision and configuring signing, the maintainer can trigger the draft workflow with the following commands. No tag or release is needed to develop locally.

```sh
git tag -a v1.0.0 -m "Sophia 1.0.0"
git push origin refs/tags/v1.0.0
```

The workflow runs frontend and Rust checks, builds on Windows x64 and Ubuntu x64 and ARM64, and collects seven installers. scripts/release.mjs draft checks version and artifact counts, assigns platform names, creates latest.json with the three updater signatures and writes SHA256SUMS. Only the draft job has release write permission. Test downloads, signatures, checksums, clean installs and upgrade behavior before manually publishing. Never publish automatically.
