# Clean up the old inbound data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Remove the old table and columns that nothing reads since inbounds and inbound configs became one entity.

**Spec:** `docs/superpowers/specs/2026-12-24-merged-inbounds-design.md`, phase 7

## Do not merge before all of this is true

- A release with phase 2 has run on the live server, and nobody needs to go back to the version before it.
- The owner has checked that one link of each type in use connects.
- The owner knows that old configs without an inbound are deleted too. Links never held them.
- A fresh backup exists, and the owner has said yes.

After this, going back to a version before phase 2 needs that backup. A downgrade makes the table and columns again, but empty.

## Global Constraints

- `/sub` answers byte for byte the same before and after.
- The PostgreSQL test in CI runs up, down and up; a real update is tested from the last release.
- Pinned links and their writer stay. So does `inbound.type`: it is the type of an inbound that was never read. So does the panel address filler in `host.ip`: it loses nothing and keeps the duplicate check simple.
- No committed Alembic revision is edited.

### Task 1: One migration, and the code without the old parts

**Files:** new Alembic revision; `src/inbounds/models.py`, `src/inbounds/service.py`; `tests/test_inbound_links.py`, `tests/test_inbounds_api.py`, `tests/test_accounts_off_api.py`, `tests/test_activity_panel.py`; `.github/workflows/ci.yml` (the PostgreSQL step)

- [ ] **Step 1: Failing test** `tests/test_old_inbound_data.py`, on PostgreSQL in CI like the other migration tests: with an inbound, its link and an old config, the upgrade removes `inbound_config` and the columns `port domain request_host sni address path develop security` of `inbound`; the inbound and its link keep every other value. The downgrade makes them again, and the version before can insert a row.
- [ ] **Step 2: Migration.** Drop the table, the columns and their indexes, then the PostgreSQL enum types that no other column uses (`inboundtype` stays). The table's rows without an inbound go too; phase 2's migration counted them in its log. Set `lock_timeout` so a busy server fails fast instead of blocking `/sub`.
- [ ] **Step 3: Code.** Remove `InboundConfig`, `Inbound.inbound_configs`, the eight columns and their fillers in `create_inbound`. Tests that compare with the old writer keep their expected links as text or their own small table.
- [ ] **Step 4:** Whole suite, black, migrations up, down and up again on PostgreSQL from empty and from the previous release.
- [ ] **Step 5:** Commit with `Help-Not-Needed: only unused data is removed`.

### Task 2: Live check (the owner)

Per type in use: open one customer's subscription in the app the customers use, connect, load a page. Compare the output of `scripts/subscription_fingerprint.py` made before and after the update; they must be the same.
