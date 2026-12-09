# SCHEMA_NOTES.md — Verified AuroraDB.db Schema

> **Rule 4:** Do not guess table or column names. Only record schema details verified directly against a live `AuroraDB.db` copy via read-only inspection.

## 1. Database Metadata
- **Aurora 4X Version:** _TBD_
- **SQLite Page Size / Encoding:** _TBD_
- **Game Time Epoch & Units:** _TBD (verify `GameTime` / date conversion formula against live save)_
- **Player Race Anchor (`RaceID`):** _TBD_

## 2. Verified Tables & Join Keys
_No tables inspected yet. Populate during schema discovery._

| Table | Primary Key | Key Foreign / Join Keys | Verified Purpose |
| :--- | :--- | :--- | :--- |
| _TBD_ | _TBD_ | _TBD_ | _TBD_ |

## 3. Fog-of-War & Intelligence Filtering Tables
_Document exact tables/flags governing surveyed systems, bodies, mineral visibility, and alien contacts._

- **Known Systems / Jump Points:** _TBD_
- **Surveyed Bodies & Minerals:** _TBD_
- **Known Alien Races / Contacts / Wrecks:** _TBD_

## 4. Known Quirks & Caveats
- _TBD (e.g., sentinel values, soft deletes, boolean integer conventions, nullable FKs)_

## 5. Unverified / Pending Areas
- Full schema inventory pending test copy of `AuroraDB.db`.
