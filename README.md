# GestureLab

**Explore. Experiment. Understand.**

GestureLab is a desktop educational environment for exploring mathematics,
physics, and music through interactive simulations controlled by webcam hand
tracking. Mouse and keyboard are always supported, and no webcam is required.

## Status

Early development (M0: project foundation). See [ROADMAP](docs/ROADMAP.md).

## Planned features (0.1)

- Function Explorer (mathematics)
- Projectile Simulator (physics)
- Wave Synthesizer (music and acoustics)
- Hand tracking with MediaPipe (pointing, pinch, release)

## Tech stack

Tauri 2 (Rust), TypeScript, Vite, Canvas 2D, MediaPipe Hand Landmarker,
Web Audio API, KaTeX, Vitest.

## Development setup (Windows)

Requirements: Node.js LTS, Git, Rust, WebView2 (included in current Windows).

```
npm install
npm run tauri dev     # run the desktop app
npm run dev           # frontend only, in the browser at http://localhost:1420
npm test              # unit tests
npm run build         # type-check and production build
```

### Rust toolchain note

The project currently builds with the GNU toolchain (`x86_64-pc-windows-gnu`)
and MinGW from MSYS2 (`binutils` and `gcc`), not the MSVC Build Tools. Tauri
officially supports MSVC, so the GNU setup is a convenience for development.
`src-tauri/Cargo.toml` sets `crate-type = ["rlib"]` because the default
`cdylib` exceeds the Windows DLL export limit with the GNU linker. Mobile
targets would need that restored.

## License

To be decided.