# loopfidget

loopfidget is a single-purpose 3D fidget toy for iPhone. Drag the orange rotor, flick it to give it momentum, or press the center button for a rigid tactile click. The FEEL control turns haptics on and off.

The app uses Expo 57, React Native, `expo-haptics`, and `expo-linear-gradient`. The 3D depth and motion are built from native views and transforms, so there is no game engine or model download in the interaction path.

## Run

```bash
pnpm install
pnpm ios
```

Expo Go can preview the project on an iPhone. Native haptics require a physical device.

## GitHub build check

The workflow in `.github/workflows/verify.yml` runs automatically on pushes and pull requests. It installs the locked dependencies, checks TypeScript, and creates a production Expo web bundle as a platform-independent build test.

```bash
pnpm typecheck
pnpm build:web
```

## Download an iOS build from GitHub

Open **Actions → Build iOS Simulator → Run workflow**. When it finishes, download the `loopfidget-ios-simulator` artifact from the workflow run. The ZIP contains an unsigned `.app` for Apple's iOS Simulator.

A physical-device or App Store build requires Apple signing credentials. Those belong in encrypted GitHub or EAS credentials, never in this repository.
