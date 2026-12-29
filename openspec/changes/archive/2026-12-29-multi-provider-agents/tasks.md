# Tasks

## 1. Shared provider model and configuration

- [x] 1.1 Add `ProviderId`/provider metadata catalogue in `shared/providers.ts` and extend shared types with provider/model fields, provider status, task overrides and live session provider
- [x] 1.2 Update config loading/normalization for default provider/model, environment overrides and local config persistence
- [x] 1.3 Update roster validation/overrides for provider and provider-specific model; assign all five providers across the shipped 22 seats

## 2. Provider runner and availability

- [x] 2.1 Implement provider availability probing (`server/providers.ts`)
- [x] 2.2 Implement provider-specific arg builders and stream parsers for Claude, Codex, OpenCode, Cursor and Agy in `server/runner.ts` with `ProviderRunner`
- [x] 2.3 Wire provider resolution, task overrides, logs, live sessions and approval gate through `TaskStore`, `LiveTracker` and `server/index.ts` APIs

## 3. Characters and UI

- [x] 3.1 Add provider-specific procedural 3D characters and provider selection in `OfficeScene`
- [x] 3.2 Add provider badges, Provider tab, office default provider selector, Inspector seat provider/model overrides and Composer task provider/model overrides
- [x] 3.3 Update TaskBoard, TeamPanel, LivePanel and App shell status/legend for providers

## 4. Tests and verification

- [x] 4.1 Add/update tests for provider args/parsers, availability, config/roster normalization, task provider resolution and API persistence
- [x] 4.2 Update README/architecture/check output and docs for multi-provider setup
- [x] 4.3 Run `npm run verify` (typecheck, tests, check, specs validation, build) and fix failures
- [x] 4.4 Archive the OpenSpec change after verification
