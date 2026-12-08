# FlexFlow mobile

Expo SDK 58, React Native, Expo Router and the existing Supabase account and tables. Run commands from `apps/mobile` with Node 24 and npm. The root remains the Next.js project.

## Windows

```powershell
git switch codex/mobile-expo
cd apps/mobile
npm ci
Copy-Item .env.example .env.local
npx expo start --lan
```

Populate the two public values using the website's Supabase URL and anon/publishable key. Use a separate test account or a staging Supabase project when verifying write operations. Keep server keys out of Expo environment variables. Use an SDK-compatible Expo Go when available, or use a development build for the complete native configuration.

Install Android Studio with Android SDK Platform, Build Tools, Platform Tools and Emulator. Use the JDK supported by the generated Gradle project. Add the SDK's platform-tools to PATH and set ANDROID_HOME. Start an AVD in Device Manager or enable USB debugging on a device, then run `adb devices` and `npx expo run:android`. Install a preview APK through the EAS build link or `adb install path-to.apk`.

## MacBook

```sh
git fetch origin
git switch --track origin/codex/mobile-expo
cd apps/mobile
node --version
npm --version
xcodebuild -version
xcode-select -p
xcrun simctl list devices booted
npm ci
cp .env.example .env.local
npx expo run:ios
```

Fill in the public environment values before starting. On subsequent checkouts use `git switch codex/mobile-expo` and `git pull --ff-only`. For a connected iPhone use `npx expo run:ios --device`. The owner handles Apple sign-in, device trust, Developer Mode and signing.

## EAS

From this directory sign in with `npx eas-cli@latest login`, then link the owner's EAS project with `npx eas-cli@latest init`. Configure the public environment variables on EAS. Review account quota and signing before starting a cloud build.

- Android internal APK: `npx eas-cli@latest build -p android --profile preview`
- iPhone internal build: register the device with `npx eas-cli@latest device:create`, then `npx eas-cli@latest build -p ios --profile preview`. Open the resulting installation link on the registered iPhone.
- iOS Simulator artifact: `npx eas-cli@latest build -p ios --profile simulator`
- Development client: use the development profile, then `npx expo start --dev-client`.
- Store artifacts: use the production profile after signing, branding and privacy metadata are reviewed. Store submission is a separate step.

## Verification

### Phone acceptance

1. On Android and iPhone, open the app, check the safe areas and keyboard on a small display, then verify all three languages and system, dark and custom colors.
2. With a disposable test account, register, confirm email, sign in, relaunch, suspend, and resume. Check session restoration and refresh after a token expires.
3. Create three tasks, complete one, verify 1/3 and stable positions, then check All Tasks and project subtasks. Include an unfinished long-term task and a multi-day task.
4. Simulate a date change while active and while suspended. Verify today's tasks, study plans, calendar and recurring plans update on resume.
5. Delay an interval plan twice on its due dates and confirm prior completions and upcoming reminders. Import a dated and undated study plan, including a duplicate and an invalid date.
6. In staging, use two devices on account A to verify Realtime, offline/reconnect and an old clipboard draft racing against a clear. Verify that the stale draft reports a conflict.
7. With a separate account B, check isolation on task, memo, attachment and clipboard queries, signed attachment URLs and deletion RPCs. Upload, preview and remove disposable attachments. Permanently delete disposable trashed tasks and projects.
8. Verify release icon, splash screen and notification delivery on native builds. Confirm that disabling reminders cancels future notifications.

`npm run typecheck`, `npx expo-doctor` and `npx expo export --platform all`. Run the website build from the repository root. For real-device smoke tests, use disposable accounts to verify email confirmation, restart/session restoration, task counts and order, date rollover, recurring adjustments, file handling, clipboard clear, notifications and two-device RLS isolation.
