# SCHEMA_NOTES.md — Verified AuroraDB.db Schema

> **Rule 4:** Only schema details verified directly via read-only inspection (`?mode=ro`) against `data/AuroraDB.db` are recorded here. Zero uncontacted NPR, unsurveyed body, or hidden mineral data is included.

## 1. Database Metadata & Anchors
- **SQLite Engine / Format:** SQLite `3.53.4` (`page_size = 1024`, `encoding = UTF-8`, `journal_mode = delete`, `user_version = 0`, 216 tables, 2 explicit indexes).
- **Multi-Game Architecture:** `AuroraDB.db` stores multiple saves in shared `FCT_*` tables distinguished by `GameID`.
- **Verified Games & Player Races (`FCT_Race.NPR = 0`):**
  - `GameID = 160` (`"Example Game"`, `StartYear = 2050`, `GameTime = 0`, `LastViewed = 0`) -> `RaceID = 903` (`"Federation"` / `"Terran Federation"`)
  - `GameID = 161` (`"The Unseen World"`, `StartYear = 2000`, `GameTime = 241914840`, `LastViewed = 1`) -> `RaceID = 909` (`"DIR"` / `"Directorate"`)
- **Game Time Epoch & Units:** `GameTime` (and `Time` / `IncrementTime` / `LastContactTime` / `FirstDetected`) is stored as `Double` **seconds elapsed** since `StartYear`-01-01 00:00:00.
  - Anchor check on `GameID = 161`: `StartYear = 2000`, `GameTime = 241914840` seconds (`~7.67` years, late August 2007). Exact calendar convention (Gregorian leap years vs fixed 365-day year) should be cross-checked against a dated `FCT_GameLog` entry if exact day-of-month parity with the UI is required.

---

## 2. Verified Core Tables & Join Keys

### A. Games, Races & Time Increments
- **`FCT_Game`** (`PK: GameID`): `GameName`, `StartYear`, `GameTime`, `LastViewed`, `DefaultRaceID`, `SubPulseLength`, `ResearchSpeed`, `SurveySpeed`, `TerraformingSpeed`.
- **`FCT_Race`** (`PK: RaceID`): `GameID`, `NPR` (`0` = player race), `SpecialNPRID`, `NeutralRace`, `RaceName`, `RaceTitle`, `WealthPoints`, `PreviousWealth`, `StartingWealth`, `AnnualWealth`, `GovTypeID`, `FlagPic`, `HullPic`, `Red`, `Green`, `Blue`.
- **`GovType`** (`PK: GovTypeID`): `GovName` and government modifiers (`ResearchRate`, `GrowthMod`, `ConstMod`, etc.).
- **`FCT_Increments`** (`PK: IncrementID`): `GameID`, `GameTime`, `Length` (historical turn/increment cadence; 837 rows in `GameID = 161`).

### B. Systems, Stars, Bodies & Survey Intelligence
- **`FCT_RaceSysSurvey`** (`PK: (RaceID, SystemID)`): `GameID`, `Name`, `Discovered` (display date string), `DiscoveredTime` (`Double`), `SurveyDone` (grav survey flag), `GeoSurveyDefaultDone`, `ControlRaceID`, `ForeignFleetRaceID`, `DangerRating`, `Xcor`, `Ycor` (galactic map coordinates).
- **`FCT_System`** (`PK: SystemID`): `GameID`, `SystemNumber`, `Age`, `AbundanceModifier`, `Stars`, `SystemTypeID`, `DustDensity`, `SolSystem`.
- **`FCT_Star`** (`PK: StarID`): `GameID`, `SystemID`, `StarTypeID` -> `DIM_StellarType.StellarTypeID`, `Name`, `ComponentNumber`, `Luminosity`, `OrbitalDistance`, `Xcor`, `Ycor`.
- **`FCT_JumpPoint`** (`PK: WarpPointID`): `GameID`, `SystemID`, `Distance`, `Bearing`, `WPLink` (paired `WarpPointID` or `0`), `Xcor`, `Ycor`, `JumpGateStrength`, `JumpGateRaceID`.
- **`FCT_RaceJumpPointSurvey`** (no declared PK; keys: `RaceID`, `WarpPointID`, `GameID`): `Explored`, `Charted`, `AlienUnits`, `Hide`, `MilitaryRestricted`. **Quirk:** Aurora pre-populates rows for undiscovered jump points with `Charted = 0, Explored = 0, Hide = 0`—discovered jump points MUST filter `COALESCE(Hide, 0) = 0 AND (COALESCE(Charted, 0) = 1 OR COALESCE(Explored, 0) = 1)`.
- **`FCT_RaceSurveyLocation`** (keys: `GameID`, `RaceID`, `SystemID`, `LocationNumber`): presence of rows indicates completed gravitational survey locations for `(GameID, RaceID, SystemID)`.
- **`FCT_SystemBody`** (`PK: SystemBodyID`): `GameID`, `SystemID`, `StarID`, `ParentBodyID`, `BodyTypeID`, `Name` (raw/internal name), `OrbitalDistance`, `Radius`, `Gravity`, `Mass`, `SurfaceTemp`, `BaseTemp`, `AtmosPress`, `HydroExt`, `RadiationLevel`, `DustLevel`, `RuinID`, `RuinRaceID`, `AbandonedFactories`, `Xcor`, `Ycor`.
- **`FCT_SystemBodyName`** (`PK: (RaceID, SystemBodyID)`): `GameID`, `SystemID`, `Name` (race-specific display name). **Contains all bodies in known systems, including unsurveyed bodies.**
- **`FCT_SystemBodySurveys`** (no declared PK; keys: `GameID`, `RaceID`, `SystemBodyID`): presence of a row indicates the body is **geologically surveyed** by `RaceID`.
- **`FCT_MissileGeoSurvey`** (`PK: (SystemBodyID, RaceID)`): `GameID`, `SurveyPoints` (partial geo-survey progress).
- **`FCT_AtmosphericGas`** (keys: `GameID`, `SystemBodyID`, `AtmosGasID` -> `DIM_Gases.GasID`): `AtmosGasPercentage`, `GasAtm`, `FrozenOut`.
- **`FCT_MineralDeposit`** (keys: `GameID`, `MaterialID`, `SystemID`, `SystemBodyID`): `Amount`, `Accessibility`, `HalfOriginalAmount`, `OriginalAcc`.
  - `MaterialID` (`1..11`) verified directly via `FCT_ClassMaterials` vs `FCT_ShipDesignComponents` mineral sums on `ShipClassID = 75951`: `1=Duranium, 2=Neutronium, 3=Corbomite, 4=Tritanium, 5=Boronide, 6=Mercassium, 7=Vendarite, 8=Sorium, 9=Uridium, 10=Corundium, 11=Gallicite`.

### C. Colonies, Economy, Industry & Research
- **`FCT_Population`** (no declared PK; logical key: `PopulationID`): `GameID`, `RaceID`, `SpeciesID`, `PopName`, `Capital`, `Population` (**in millions**, e.g. Earth `1178.22`M, Luna `0.010`M), `SystemID`, `SystemBodyID`, `FuelStockpile`, `MaintenanceStockpile`, `Efficiency`, `UnrestPoints`, `PoliticalStatus` -> `DIM_PopPoliticalStatus.StatusID`, plus mineral stockpile columns (`Duranium`..`Gallicite`, `LastDuranium`..`LastGallicite`, `ReserveDuranium`..`ReserveGallicite`).
- **`FCT_PopulationInstallations`** (keys: `GameID`, `PopID` -> `FCT_Population.PopulationID`, `PlanetaryInstallationID` -> `DIM_PlanetaryInstallation.PlanetaryInstallationID`): `Amount`.
- **`FCT_IndustrialProjects`** (`PK: ProjectID`): `GameID`, `RaceID`, `PopulationID`, `ProductionType`, `ProductionID`, `Amount`, `PartialCompletion`, `ProdPerUnit`, `Description`, `Pause`, `Queue`, mineral costs.
- **`FCT_Shipyard`** (`PK: ShipyardID`): `GameID`, `RaceID`, `PopulationID`, `SYType`, `ShipyardName`, `Slipways`, `Capacity`, `BuildClassID`, `RetoolClassID`, `TaskType`, `RequiredBP`, `CompletedBP`, `PauseActivity`.
- **`FCT_ShipyardTask`** (`PK: TaskID`): `GameID`, `RaceID`, `PopulationID`, `ShipyardID`, `TaskTypeID`, `FleetID`, `ShipID`, `ClassID`, `TotalBP`, `CompletedBP`, `UnitName`, `Paused`.
- **`FCT_WealthHistory`** (keys: `GameID`, `RaceID`, `IncrementTime`): `WealthAmount` (historical empire wealth time series).
- **`FCT_WealthData`** (keys: `GameID`, `RaceID`, `UseID` -> `DIM_WealthUse.WealthUseID`): `Amount`, `TimeUsed`.
- **`FCT_RaceMineralData`** (keys: `RaceID`, `GameID`, `PopulationID`, `MineralID`, `MineralDataType` -> `DIM_MineralDataType.MineralDataType`, `Time`): `Amount` (historical mineral ledger).
- **`FCT_RaceTech`** (keys: `GameID`, `TechID` -> `FCT_TechSystem.TechSystemID`, `RaceID`): `Obsolete`.
- **`FCT_TechSystem`** (`PK: TechSystemID`): `Name`, `ComponentName`, `CategoryID` -> `DIM_ResearchCategories.CategoryID`, `RaceID`, `TechTypeID` -> `DIM_TechType.TechTypeID`, `DevelopCost`, `GameID` (**`0` for shared/base techs, `<GameID>` for race-designed techs**).
- **`FCT_ResearchProject`** (`PK: ProjectID`): `GameID`, `RaceID`, `PopulationID`, `TechID`, `Facilities`, `ResSpecID` (**NOTE:** this is the tech's `ResearchFieldID`, NOT `CommanderID`), `ResearchPointsRequired`, `Pause`.
  - Assigned scientists link from `FCT_Commander` via `CommanderType = 3 AND CommandType = 7 AND CommandID = FCT_ResearchProject.ProjectID` (`FCT_Commander.ResSpecID` -> `DIM_ResearchField.ResearchFieldID`; `FCT_CommanderBonuses.BonusID = 3` is Research bonus, `BonusID = 27` is Research Admin).
- **`FCT_ShippingLines`** (`PK: ShippingLineID`): `GameID`, `EmpireID` (maps to player `RaceID`), `LineName`, `ShortName`, `ShipNum`, `WealthBalance`, `LastDividendPaid`, `MaxAssets`.
- **`FCT_ShippingWealthData`** (keys: `GameID`, `ShippingLineID`, `ShipID`, `TradeTime`): `Contract`, `Colonist`, `Fuel`, `Amount`, `TradeGood`, `OriginPop`, `DestinationPop`.
- **`FCT_PopInstallationDemand`** (keys: `GameID`, `PopulationID`, `InstallationID` -> `DIM_PlanetaryInstallation.PlanetaryInstallationID`): `Amount`, `Export` (`1` = export/supply, `0` = import/demand), `NonEssential`.

### D. Fleets, Ships, Classes & Commanders
- **`FCT_Fleet`** (`PK: FleetID`): `GameID`, `RaceID`, `FleetName`, `SystemID`, `OrbitBodyID`, `ParentCommandID` -> `FCT_NavalAdminCommand.NavalAdminCommandID`, `Speed`, `Xcor`, `Ycor`, `CivilianFunction`, `ShippingLine`, `TFTraining`.
- **`FCT_FleetHistory`** (keys: `GameID`, `FleetID`, `GameTime`): `Description`.
- **`FCT_Ship`** (`PK: ShipID`): `GameID`, `RaceID`, `FleetID`, `ShipClassID` -> `FCT_ShipClass.ShipClassID`, `ShipName`, `Constructed`, `Destroyed`, `ScrapFlag`, `Fuel`, `CrewMorale`, `CurrentCrew`, `CurrentShieldStrength`, `CurrentMaintSupplies`, `GradePoints`, `HullNumber`, `ShippingLineID`, `SpeciesID`.
- **`FCT_ShipHistory`** (keys: `GameID`, `ShipID`, `GameTime`): `Description`.
- **`FCT_ShipClass`** (`PK: ShipClassID`): `GameID`, `RaceID`, `ClassName`, `HullDescriptionID` -> `FCT_HullDescription.HullDescriptionID`, `Size` (**in Hull Spaces (`HS`)**; `tonnage = Math.round(Size * 50)`), `MaxSpeed`, `FuelCapacity`, `Crew`, `Cost`, `ArmourThickness`, `ShieldStrength`, `Commercial`, `Obsolete`, `TotalNumber`, `GeoSurvey`, `GravSurvey`, `CargoCapacity`, `ColonistCapacity`.
- **`FCT_ClassComponent`** (keys: `GameID`, `ClassID` -> `FCT_ShipClass.ShipClassID`, `ComponentID` -> `FCT_ShipDesignComponents.SDComponentID`): `NumComponent`.
- **`FCT_ShipDesignComponents`** (`PK: SDComponentID`): `GameID`, `Name`, `ComponentTypeID` -> `DIM_ComponentType.ComponentTypeID`, `Size`, `Cost`, `Crew`.
- **`FCT_Commander`** (`PK: CommanderID`): `GameID`, `RaceID`, `SpeciesID`, `Name`, `RankID` -> `FCT_Ranks.RankID`, `CommanderType`, `Title`, `CommandType`, `CommandID`, `PopLocationID`, `HomeworldID`, `Deceased`, `RetireStatus`, `CareerStart`, `GameTimePromoted`, `GameTimeAssigned`, `KillTonnageCommercial`, `KillTonnageMilitary`.
- **`FCT_CommanderHistory`** (keys: `GameID`, `CommanderID`, `GameTime`): `HistoryText`.
- **`FCT_CommanderBonuses`** (keys: `GameID`, `CommanderID`, `BonusID` -> `DIM_CommanderBonusType.BonusID`): `BonusValue`.
- **`FCT_CommanderTraits`** (`PK: (CmdrID, TraitID)`): `GameID`, `CmdrID` -> `FCT_Commander.CommanderID`, `TraitID` -> `DIM_TraitsList.TraitID`.
- **`FCT_CommanderMedal`** (`PK: (MedalID, CommanderID)`): `GameID`, `NumAwarded`, `AwardReason` (`MedalID` -> `FCT_RaceMedals.MedalID` scoped by `GameID`, `RaceID`).

### E. Event Log & Static Lookup Tables
- **`FCT_GameLog`** (no declared PK; keys: `IncrementID`, `GameID`, `RaceID`): `SMOnly`, `Time`, `EventType` -> `DIM_EventType.EventTypeID`, `MessageText`, `SystemID`, `Xcor`, `Ycor`, `IDType`, `PopulationID`.
- **`DIM_EventType`** (`PK: EventTypeID`, 250 rows): `Description`, `CombatDisplay`, `DamageDisplay`, `AttackEvent`, `PlayerInterrupt`, `AIInterrupt`, `DefaultPlayer`.
- Other verified static lookup tables: `DIM_Gases`, `DIM_PlanetaryInstallation`, `DIM_ResearchField`, `DIM_ResearchCategories`, `DIM_TechType`, `DIM_ComponentType`, `DIM_MineralDataType`, `DIM_WealthUse`, `DIM_PopPoliticalStatus`, `DIM_CommanderBonusType`, `DIM_TraitsList`, `DIM_StellarType`, `DIM_MoveAction`.

### F. Known Alien Intelligence (Player-Scoped)
All alien intel tables are scoped per observing player race using **inconsistent viewing-race column names** (never query `FCT_Race`, `FCT_Fleet`, `FCT_Ship`, or `FCT_Population` without filtering to player `RaceID`):
- **`FCT_AlienRace`** (`PK: (AlienRaceID, ViewRaceID)`): `GameID`, `ViewRaceID`, `AlienRaceName`, `Abbrev`, `FirstDetected`, `ContactStatus`, `CommStatus`, `DiplomaticPoints`, treaties (`TradeTreaty`, `TechTreaty`, `GeoTreaty`, `GravTreaty`).
- **`FCT_AlienClass`** (keys: `GameID`, `AlienClassID`, `AlienRaceID`, `ViewRaceID`): `ClassName`, `FirstDetected`, `MaxSpeed`, `TCS`, `ArmourStrength`, `ShieldStrength`, `ShipCount`, `Summary`.
- **`FCT_AlienShip`** (keys: `GameID`, `AlienRaceID`, `AlienClassID`, `ViewRaceID`, `ShipID`): `Name`, `Speed`, `LastX`, `LastY`, `LastSysID`, `LastContactTime`, `FirstDetected`, `Destroyed`, `DamageTaken`.
- **`FCT_AlienPopulation`** (keys: `GameID`, `ViewingRaceID`, `AlienRaceID`, `PopulationID`): `PopulationName`, `PopulationAmount`, estimated installations.
- **`FCT_AlienSystem`** (keys: `GameID`, `SystemID`, `AlienRaceID`, `DetectRaceID`).
- **`FCT_Contacts`** (`PK: UniqueID`): `GameID`, `DetectRaceID`, `ContactRaceID`, `SystemID`, `ContactID`, `ContactName`, `CreationTime`, `LastUpdate`, `ContactType`, `ContactStrength`, `Xcor`, `Ycor`.
- **`FCT_KnownRuinRace`** (`PK: (RuinRaceID, RaceID)`): `GameID` -> `FCT_RuinRace.RuinRaceID`.
- **`FCT_KnownSpecies`** (keys: `GameID`, `SpeciesID`, `ViewRaceID`, `Status`).

---

## 3. Fog-of-War & Intelligence Filtering Rules (Mandatory)
Every query in Layer 1 (`packages/server/src/sync`) MUST bind `GameID` and the player's `RaceID` and enforce these invariants:

1. **Systems:** Join `FCT_System` through `FCT_RaceSysSurvey` (`WHERE GameID = :gameId AND RaceID = :raceId`). Never query `FCT_System` or `FCT_Star` directly without an inner join to `FCT_RaceSysSurvey`.
2. **Jump Points:** Only expose `FCT_JumpPoint` rows with a matching `FCT_RaceJumpPointSurvey` row where `RaceID = :raceId AND GameID = :gameId AND COALESCE(Hide, 0) = 0 AND (COALESCE(Charted, 0) = 1 OR COALESCE(Explored, 0) = 1)`, and only reveal `WPLink` destination system names if the linked system is also in `FCT_RaceSysSurvey` for `:raceId`.
3. **System Bodies & Ruins:**
   - Known bodies in known systems come from `FCT_SystemBody` joined to `FCT_RaceSysSurvey` (`GameID` + `SystemID` + `RaceID = :raceId`), using `COALESCE(FCT_SystemBodyName.Name, FCT_SystemBody.Name)` for display name.
   - **Ruin fields (`RuinID`, `RuinRaceID`, `AbandonedFactories`, `ArtifactReserve`)** and **atmospheric detail (`FCT_AtmosphericGas`)** should be gated behind `FCT_SystemBodySurveys` (`GameID = :gameId AND RaceID = :raceId`) or an owned `FCT_Population` on that body unless confirmed otherwise.
4. **Minerals (Strict Spoiler Gate):** Query `FCT_MineralDeposit` **ONLY** via `INNER JOIN FCT_SystemBodySurveys s ON s.SystemBodyID = md.SystemBodyID AND s.GameID = md.GameID AND s.RaceID = :raceId`. Never join via `FCT_SystemBodyName` (which includes unsurveyed bodies in known systems).
5. **Event Log (`FCT_GameLog`):** Always filter `WHERE GameID = :gameId AND RaceID = :raceId AND COALESCE(SMOnly, 0) = 0`.
6. **Alien Intelligence & Contacts:** Never read raw `FCT_Race` (`NPR = 1`), raw `FCT_Ship`, raw `FCT_Fleet`, or raw `FCT_Population` for other races. Read **only** from `FCT_AlienRace` (`ViewRaceID`), `FCT_AlienClass` (`ViewRaceID`), `FCT_AlienShip` (`ViewRaceID`), `FCT_AlienPopulation` (`ViewingRaceID`), `FCT_AlienSystem` (`DetectRaceID`), `FCT_Contacts` (`DetectRaceID`), `FCT_AlienRaceSensor` (`ViewingRaceID`), `FCT_AlienRaceSystemStatus` (`ViewingRaceID`), `FCT_STODetected` (`DetectingRaceID`), `FCT_KnownSpecies` (`ViewRaceID`), and `FCT_KnownRuinRace` (`RaceID`).
7. **Wrecks (`FCT_Wrecks`):** `FCT_Wrecks` carries `RaceID` (the wreck's owning race, NOT viewing race). Gate visible wrecks by `SystemID` known in `FCT_RaceSysSurvey` (or active `FCT_Contacts` / player presence)—verify against live wreck contacts before exposing wrecks to UI.

---

## 4. Known Quirks & Caveats
- **Zero SQL Foreign Keys & Almost No Indexes:** Only 2 explicit indexes exist across 216 tables; enforce `GameID` + `RaceID` filters in every join and avoid unindexed full-table cross-joins.
- **Inconsistent Foreign Key Column Names:**
  - `FCT_PopulationInstallations.PopID` -> `FCT_Population.PopulationID`
  - `FCT_CommanderTraits.CmdrID` -> `FCT_Commander.CommanderID`
  - `FCT_ClassComponent.ClassID` / `FCT_ClassMaterials.ClassID` -> `FCT_ShipClass.ShipClassID`
  - `FCT_GameLog.EventType` -> `DIM_EventType.EventTypeID`
  - Alien intel viewing-race columns vary across `ViewRaceID`, `ViewingRaceID`, `DetectRaceID`, `DetectingRaceID`, and `RaceID`.
- **`FCT_TechSystem.GameID` Split:** Built-in technologies use `GameID = 0`, while race-generated component/missile/engine technologies use `GameID = <GameID>`. Join `FCT_RaceTech.TechID = FCT_TechSystem.TechSystemID` without restricting `FCT_TechSystem.GameID = :gameId` (use `GameID IN (0, :gameId)`).
- **Boolean Storage:** SQLite stores Aurora booleans as `0` / `1` integers (confirmed via `typeof(Destroyed) = 'integer'`), though DDL uses mixed `Boolean` / `Numeric` / `Integer` affinities and mixed `FALSE`/`0` defaults. Normalize booleans explicitly with `Boolean(val)` / `val === 1` in TypeScript.
- **Unsurveyed Bodies in `FCT_SystemBodyName`:** In `GameID = 161, RaceID = 909`, `FCT_SystemBodyName` has `629` rows while `FCT_SystemBodySurveys` has `391` rows—do not treat `FCT_SystemBodyName` as proof of geological survey.
- **Verified Units & Mineral IDs (`GameID = 161`):**
  - `MaterialID` (`1..11`) maps deterministically to `Duranium..Gallicite` (verified against `FCT_ClassMaterials` + `FCT_ShipDesignComponents`).
  - `FCT_ShipClass.Size` is stored in Hull Spaces (`HS`; multiply by `50` for tonnage).
  - `FCT_Population.Population` is stored in millions.
- **Read-Only Opening:** Always open `AuroraDB.db` using `new DatabaseSync(\`file:\${encodeURI(absPath)}?mode=ro\`, { readOnly: true })` (note URI encoding for paths containing spaces).

---

## 5. Unverified / Deferred Areas
- Ground combat & formation hierarchy (`FCT_GroundUnitFormation`, `FCT_GroundUnitFormationElement`, `FCT_GroundUnitClass`) — deferred until ground dossier/dispatch milestones.
- Detailed `FCT_GameLog.IDType` polymorphic target IDs and combat telemetry (`FCT_MissileSalvo`, `FCT_Wrecks` visibility rules).
- Shipping lines & civilian trade flows (`FCT_ShippingLines`, `FCT_ShippingWealthData`, `FCT_PopTradeBalance`).
