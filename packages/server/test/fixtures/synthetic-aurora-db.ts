import { DatabaseSync } from "node:sqlite";

export function createSyntheticAuroraDb(dbPath: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE FCT_Game (
        GameID INTEGER PRIMARY KEY,
        GameName TEXT,
        StartYear INTEGER,
        GameTime REAL,
        LastViewed REAL
      );

      CREATE TABLE FCT_Race (
        RaceID INTEGER PRIMARY KEY,
        GameID INTEGER,
        NPR INTEGER,
        RaceName TEXT,
        RaceTitle TEXT,
        WealthPoints REAL,
        AnnualWealth INTEGER
      );

      CREATE TABLE FCT_System (
        SystemID INTEGER PRIMARY KEY,
        GameID INTEGER,
        SystemNumber INTEGER
      );

      CREATE TABLE FCT_RaceSysSurvey (
        GameID INTEGER,
        RaceID INTEGER,
        SystemID INTEGER,
        Name TEXT,
        Discovered TEXT,
        DiscoveredTime REAL,
        SurveyDone INTEGER,
        GeoSurveyDefaultDone INTEGER,
        Xcor INTEGER,
        Ycor INTEGER,
        PRIMARY KEY (RaceID, SystemID)
      );

      CREATE TABLE FCT_Star (
        StarID INTEGER PRIMARY KEY,
        GameID INTEGER,
        SystemID INTEGER,
        Name TEXT
      );

      CREATE TABLE FCT_JumpPoint (
        WarpPointID INTEGER PRIMARY KEY,
        GameID INTEGER,
        SystemID INTEGER
      );

      CREATE TABLE FCT_RaceJumpPointSurvey (
        GameID INTEGER,
        RaceID INTEGER,
        WarpPointID INTEGER,
        Charted INTEGER DEFAULT 0,
        Explored INTEGER DEFAULT 0,
        Hide INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_RaceSurveyLocation (
        RaceID INTEGER,
        GameID INTEGER,
        SystemID INTEGER,
        LocationNumber INTEGER
      );

      CREATE TABLE FCT_SystemBody (
        SystemBodyID INTEGER PRIMARY KEY,
        SystemID INTEGER,
        GameID INTEGER,
        Name TEXT,
        OrbitalDistance REAL,
        Radius INTEGER,
        Gravity REAL,
        SurfaceTemp REAL
      );

      CREATE TABLE FCT_SystemBodyName (
        RaceID INTEGER,
        SystemBodyID INTEGER,
        GameID INTEGER,
        SystemID INTEGER,
        Name TEXT,
        PRIMARY KEY (RaceID, SystemBodyID)
      );

      CREATE TABLE FCT_SystemBodySurveys (
        GameID INTEGER,
        RaceID INTEGER,
        SystemBodyID INTEGER
      );

      CREATE TABLE FCT_MineralDeposit (
        GameID INTEGER,
        MaterialID INTEGER,
        SystemID INTEGER,
        SystemBodyID INTEGER,
        Amount REAL,
        Accessibility REAL
      );

      CREATE TABLE DIM_PlanetaryInstallation (
        PlanetaryInstallationID INTEGER PRIMARY KEY,
        Name TEXT,
        ResearchValue REAL DEFAULT 0
      );

      CREATE TABLE FCT_Population (
        PopulationID INTEGER PRIMARY KEY,
        GameID INTEGER,
        RaceID INTEGER,
        PopName TEXT,
        Capital INTEGER,
        Population REAL,
        Efficiency REAL,
        UnrestPoints REAL,
        FuelStockpile REAL,
        MaintenanceStockpile REAL,
        SystemID INTEGER,
        SystemBodyID INTEGER,
        ColonistDestination INTEGER DEFAULT 0,
        AvailableColonists REAL DEFAULT 0,
        Duranium REAL DEFAULT 0,
        Neutronium REAL DEFAULT 0,
        Corbomite REAL DEFAULT 0,
        Tritanium REAL DEFAULT 0,
        Boronide REAL DEFAULT 0,
        Mercassium REAL DEFAULT 0,
        Vendarite REAL DEFAULT 0,
        Sorium REAL DEFAULT 0,
        Uridium REAL DEFAULT 0,
        Corundium REAL DEFAULT 0,
        Gallicite REAL DEFAULT 0
      );

      CREATE TABLE FCT_PopulationInstallations (
        GameID INTEGER,
        PopID INTEGER,
        PlanetaryInstallationID INTEGER,
        Amount REAL
      );

      CREATE TABLE FCT_HullDescription (
        HullDescriptionID INTEGER PRIMARY KEY,
        Description TEXT,
        HullAbbr TEXT
      );

      CREATE TABLE FCT_ShipClass (
        ShipClassID INTEGER PRIMARY KEY,
        ClassName TEXT,
        GameID INTEGER,
        RaceID INTEGER,
        HullDescriptionID INTEGER,
        Size REAL,
        MaxSpeed INTEGER,
        Commercial INTEGER,
        Crew INTEGER,
        CargoCapacity INTEGER DEFAULT 0,
        ColonistCapacity INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_Fleet (
        FleetID INTEGER PRIMARY KEY,
        GameID INTEGER,
        FleetName TEXT,
        RaceID INTEGER,
        SystemID INTEGER,
        Speed INTEGER,
        CivilianFunction INTEGER DEFAULT 0,
        ShippingLine INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_Ship (
        ShipID INTEGER PRIMARY KEY,
        GameID INTEGER,
        FleetID INTEGER,
        ShipName TEXT,
        Constructed REAL,
        Destroyed INTEGER DEFAULT 0,
        Fuel REAL,
        CrewMorale REAL,
        CurrentCrew INTEGER,
        RaceID INTEGER,
        ShipClassID INTEGER,
        ShippingLineID INTEGER DEFAULT 0
      );

      CREATE TABLE DIM_ResearchField (
        ResearchFieldID INTEGER PRIMARY KEY,
        FieldName TEXT
      );

      CREATE TABLE DIM_TechType (
        TechTypeID INTEGER PRIMARY KEY,
        Description TEXT,
        FieldID INTEGER
      );

      CREATE TABLE FCT_TechSystem (
        TechSystemID INTEGER PRIMARY KEY,
        Name TEXT,
        GameID INTEGER DEFAULT 0,
        TechTypeID INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_RaceTech (
        GameID INTEGER,
        TechID INTEGER,
        RaceID INTEGER
      );

      CREATE TABLE FCT_Commander (
        CommanderID INTEGER PRIMARY KEY,
        GameID INTEGER,
        RaceID INTEGER,
        Name TEXT,
        CommanderType INTEGER DEFAULT 3,
        CommandType INTEGER DEFAULT 0,
        CommandID INTEGER DEFAULT 0,
        ResSpecID INTEGER DEFAULT 0,
        Deceased INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_CommanderBonuses (
        CommanderID INTEGER,
        BonusID INTEGER,
        BonusValue REAL,
        GameID INTEGER
      );

      CREATE TABLE FCT_ResearchProject (
        ProjectID INTEGER PRIMARY KEY,
        GameID INTEGER,
        TechID INTEGER,
        RaceID INTEGER,
        PopulationID INTEGER,
        Facilities INTEGER,
        ResSpecID INTEGER,
        ResearchPointsRequired REAL,
        Pause INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_ResearchQueue (
        GameID INTEGER,
        PopulationID INTEGER,
        TechSystemID INTEGER,
        CurrentProjectID INTEGER,
        ResearchOrder INTEGER
      );

      CREATE TABLE DIM_MineralDataType (
        MineralDataType INTEGER PRIMARY KEY,
        Income INTEGER DEFAULT 0,
        DisplayOrder INTEGER DEFAULT 0,
        Description TEXT
      );

      CREATE TABLE FCT_RaceMineralData (
        RaceID INTEGER,
        GameID INTEGER,
        PopulationID INTEGER,
        MineralID INTEGER,
        MineralDataType INTEGER,
        Time REAL,
        Amount REAL
      );

      CREATE TABLE FCT_IndustrialProjects (
        ProjectID INTEGER PRIMARY KEY,
        GameID INTEGER,
        RaceID INTEGER,
        PopulationID INTEGER,
        ProductionType INTEGER DEFAULT 0,
        Amount REAL DEFAULT 0,
        PartialCompletion REAL DEFAULT 0,
        ProdPerUnit REAL DEFAULT 0,
        Percentage REAL DEFAULT 0,
        Description TEXT,
        Pause INTEGER DEFAULT 0,
        Queue INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_Shipyard (
        ShipyardID INTEGER PRIMARY KEY,
        GameID INTEGER,
        RaceID INTEGER,
        PopulationID INTEGER,
        SYType INTEGER DEFAULT 1,
        ShipyardName TEXT,
        Slipways REAL DEFAULT 1,
        Capacity REAL DEFAULT 1000,
        BuildClassID INTEGER DEFAULT 0,
        RetoolClassID INTEGER DEFAULT 0,
        TaskType INTEGER DEFAULT 0,
        RequiredBP REAL DEFAULT 0,
        CompletedBP REAL DEFAULT 0,
        PauseActivity INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_ShipyardTask (
        TaskID INTEGER PRIMARY KEY,
        GameID INTEGER,
        RaceID INTEGER,
        PopulationID INTEGER,
        ShipyardID INTEGER,
        TaskTypeID INTEGER DEFAULT 0,
        ClassID INTEGER DEFAULT 0,
        TotalBP REAL DEFAULT 0,
        CompletedBP REAL DEFAULT 0,
        Paused INTEGER DEFAULT 0,
        UnitName TEXT
      );

      CREATE TABLE FCT_ShippingLines (
        ShippingLineID INTEGER PRIMARY KEY,
        GameID INTEGER,
        EmpireID INTEGER,
        LineName TEXT,
        ShortName TEXT,
        ShipNum INTEGER DEFAULT 0,
        WealthBalance REAL DEFAULT 0,
        LastDividendPaid REAL DEFAULT 0,
        MaxAssets REAL DEFAULT 0
      );

      CREATE TABLE FCT_ShippingWealthData (
        GameID INTEGER,
        ShippingLineID INTEGER,
        ShipID INTEGER,
        Contract INTEGER DEFAULT 0,
        Colonist INTEGER DEFAULT 0,
        Fuel INTEGER DEFAULT 0,
        Amount REAL DEFAULT 0,
        TradeTime REAL DEFAULT 0
      );

      CREATE TABLE FCT_PopInstallationDemand (
        PopulationID INTEGER,
        InstallationID INTEGER,
        Amount REAL DEFAULT 0,
        Export INTEGER DEFAULT 0,
        GameID INTEGER,
        NonEssential INTEGER DEFAULT 0
      );

      CREATE TABLE FCT_AlienRace (
        AlienRaceID INTEGER,
        ViewRaceID INTEGER,
        GameID INTEGER,
        AlienRaceName TEXT,
        FirstDetected REAL,
        ContactStatus INTEGER,
        Abbrev TEXT,
        CommStatus INTEGER,
        DiplomaticPoints REAL,
        PRIMARY KEY (AlienRaceID, ViewRaceID)
      );

      CREATE TABLE FCT_AlienClass (
        AlienClassID INTEGER,
        AlienRaceID INTEGER,
        GameID INTEGER,
        ViewRaceID INTEGER
      );

      CREATE TABLE FCT_AlienShip (
        GameID INTEGER,
        AlienRaceID INTEGER,
        AlienClassID INTEGER,
        ViewRaceID INTEGER,
        ShipID INTEGER,
        Destroyed INTEGER DEFAULT 0
      );

      CREATE TABLE DIM_EventType (
        EventTypeID INTEGER PRIMARY KEY,
        Description TEXT
      );

      CREATE TABLE FCT_GameLog (
        IncrementID INTEGER,
        GameID INTEGER,
        RaceID INTEGER,
        SMOnly INTEGER DEFAULT 0,
        Time REAL,
        EventType INTEGER,
        MessageText TEXT,
        SystemID INTEGER,
        PopulationID INTEGER
      );

      CREATE TABLE FCT_WealthHistory (
        GameID INTEGER,
        RaceID INTEGER,
        IncrementTime REAL,
        WealthAmount REAL
      );
    `);

    // Games & Races
    db.prepare(`INSERT INTO FCT_Game VALUES (?, ?, ?, ?, ?)`).run(161, "The Unseen World", 2000, 100000, 1);
    db.prepare(`INSERT INTO FCT_Game VALUES (?, ?, ?, ?, ?)`).run(999, "Other Save", 2100, 50000, 0);

    db.prepare(`INSERT INTO FCT_Race VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      909, 161, 0, "DIR", "Directorate", 15000, 3200,
    );
    db.prepare(`INSERT INTO FCT_Race VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      950, 161, 1, "Uncontacted NPR", "Secret Empire", 99999, 9999,
    );
    db.prepare(`INSERT INTO FCT_Race VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      951, 161, 1, "Contacted NPR", "Vanguard Syndicate", 50000, 4000,
    );
    db.prepare(`INSERT INTO FCT_Race VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      9901, 999, 0, "Other Player", "Other Federation", 1000, 500,
    );

    // Systems (System 1 known to 909, System 2 unknown, System 999 other game)
    db.prepare(`INSERT INTO FCT_System VALUES (?, ?, ?)`).run(1, 161, 1);
    db.prepare(`INSERT INTO FCT_System VALUES (?, ?, ?)`).run(2, 161, 2);
    db.prepare(`INSERT INTO FCT_System VALUES (?, ?, ?)`).run(3, 999, 1);

    db.prepare(`INSERT INTO FCT_RaceSysSurvey VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      161, 909, 1, "Sol", "01 January 2000", 0, 0, 0, 0, 0,
    );
    db.prepare(`INSERT INTO FCT_RaceSysSurvey VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      161, 950, 2, "Secret Home", "01 January 2000", 0, 1, 1, 100, 100,
    );

    db.prepare(`INSERT INTO FCT_Star VALUES (?, ?, ?, ?)`).run(1, 161, 1, "Sol");
    db.prepare(`INSERT INTO FCT_JumpPoint VALUES (?, ?, ?)`).run(10, 161, 1);
    db.prepare(`INSERT INTO FCT_JumpPoint VALUES (?, ?, ?)`).run(11, 161, 1);
    db.prepare(`INSERT INTO FCT_JumpPoint VALUES (?, ?, ?)`).run(12, 161, 1);
    // 10 = charted & visible, 11 = hidden, 12 = uncharted (Charted=0, Explored=0 -> MUST be excluded!)
    db.prepare(`INSERT INTO FCT_RaceJumpPointSurvey VALUES (?, ?, ?, ?, ?, ?)`).run(161, 909, 10, 1, 0, 0);
    db.prepare(`INSERT INTO FCT_RaceJumpPointSurvey VALUES (?, ?, ?, ?, ?, ?)`).run(161, 909, 11, 1, 0, 1);
    db.prepare(`INSERT INTO FCT_RaceJumpPointSurvey VALUES (?, ?, ?, ?, ?, ?)`).run(161, 909, 12, 0, 0, 0);

    // Bodies: 10 is surveyed, 11 is in FCT_SystemBodyName ONLY (unsurveyed!), 20 is in unknown System 2
    db.prepare(`INSERT INTO FCT_SystemBody VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      10, 1, 161, "Earth", 1.0, 6378, 1.0, 288,
    );
    db.prepare(`INSERT INTO FCT_SystemBody VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      11, 1, 161, "Titan", 9.5, 2575, 0.14, 94,
    );
    db.prepare(`INSERT INTO FCT_SystemBody VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      20, 2, 161, "Hidden Prime", 1.2, 6100, 0.95, 290,
    );

    db.prepare(`INSERT INTO FCT_SystemBodyName VALUES (?, ?, ?, ?, ?)`).run(909, 10, 161, 1, "Earth");
    db.prepare(`INSERT INTO FCT_SystemBodyName VALUES (?, ?, ?, ?, ?)`).run(909, 11, 161, 1, "Unsurveyed Titan");
    db.prepare(`INSERT INTO FCT_SystemBodySurveys VALUES (?, ?, ?)`).run(161, 909, 10);

    // Minerals: 10 (surveyed) + 11 (unsurveyed spoiler!) + 20 (unknown system spoiler!)
    db.prepare(`INSERT INTO FCT_MineralDeposit VALUES (?, ?, ?, ?, ?, ?)`).run(161, 1, 1, 10, 50000, 0.9);
    db.prepare(`INSERT INTO FCT_MineralDeposit VALUES (?, ?, ?, ?, ?, ?)`).run(161, 1, 1, 11, 999999, 1.0);
    db.prepare(`INSERT INTO FCT_MineralDeposit VALUES (?, ?, ?, ?, ?, ?)`).run(161, 8, 1, 11, 888888, 1.0);
    db.prepare(`INSERT INTO FCT_MineralDeposit VALUES (?, ?, ?, ?, ?, ?)`).run(161, 11, 2, 20, 777777, 1.0);

    // Colonies & Installations
    db.prepare(`INSERT INTO DIM_PlanetaryInstallation VALUES (?, ?, ?)`).run(1, "Mine", 0);
    db.prepare(`INSERT INTO DIM_PlanetaryInstallation VALUES (?, ?, ?)`).run(2, "Research Facility", 1);
    db.prepare(`INSERT INTO DIM_PlanetaryInstallation VALUES (?, ?, ?)`).run(3, "Infrastructure", 0);
    db.prepare(`INSERT INTO FCT_Population (PopulationID, GameID, RaceID, PopName, Capital, Population, Efficiency, UnrestPoints, FuelStockpile, MaintenanceStockpile, SystemID, SystemBodyID, ColonistDestination, AvailableColonists, Duranium, Sorium) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      52443, 161, 909, "Earth", 1, 1100.5, 1.0, 0, 500000, 2000, 1, 10, 1, 20.5, 20000, 15000,
    );
    db.prepare(`INSERT INTO FCT_Population (PopulationID, GameID, RaceID, PopName, Capital, Population, Efficiency, UnrestPoints, FuelStockpile, MaintenanceStockpile, SystemID, SystemBodyID, Duranium, Sorium) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      95001, 161, 950, "Secret Colony", 1, 900.0, 1.0, 0, 999999, 5000, 2, 20, 99999, 99999,
    );
    db.prepare(`INSERT INTO FCT_PopulationInstallations VALUES (?, ?, ?, ?)`).run(161, 52443, 1, 120);
    db.prepare(`INSERT INTO FCT_PopulationInstallations VALUES (?, ?, ?, ?)`).run(161, 52443, 2, 14);
    db.prepare(`INSERT INTO FCT_PopulationInstallations VALUES (?, ?, ?, ?)`).run(161, 95001, 1, 500);

    // Fleets & Ships
    db.prepare(`INSERT INTO FCT_HullDescription VALUES (?, ?, ?)`).run(1, "Geological Survey Craft", "GEC");
    db.prepare(`INSERT INTO FCT_ShipClass VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      1, "Imperial Standard", 161, 909, 1, 60.5, 328, 0, 53, 0, 0,
    );
    db.prepare(`INSERT INTO FCT_ShipClass VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      2, "Secret Dreadnought", 161, 950, 1, 400, 5000, 0, 400, 0, 0,
    );

    db.prepare(`INSERT INTO FCT_Fleet VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      100, 161, "Survey Fleet 1", 909, 1, 328, 0, 0,
    );
    db.prepare(`INSERT INTO FCT_Fleet VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      9500, 161, "Secret Armada", 950, 2, 5000, 0, 0,
    );

    db.prepare(`INSERT INTO FCT_Ship VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      101, 161, 100, "IMS Discovery", 50000, 0, 40000, 1, 53, 909, 1, 0,
    );
    db.prepare(`INSERT INTO FCT_Ship VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      102, 161, 100, "IMS Lost", 10000, 1, 0, 1, 0, 909, 1, 0,
    );
    db.prepare(`INSERT INTO FCT_Ship VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      9501, 161, 9500, "NPR Flagship", 10000, 0, 99999, 1, 400, 950, 2, 0,
    );

    // Research & Techs (GameID=0 base + GameID=161 custom)
    db.prepare(`INSERT INTO DIM_ResearchField VALUES (?, ?)`).run(5, "Construction / Production");
    db.prepare(`INSERT INTO DIM_TechType VALUES (?, ?, ?)`).run(10, "Construction", 5);
    db.prepare(`INSERT INTO FCT_TechSystem VALUES (?, ?, ?, ?)`).run(1, "Trans-Newtonian Technology", 0, 10);
    db.prepare(`INSERT INTO FCT_TechSystem VALUES (?, ?, ?, ?)`).run(2, "Custom Ion Engine", 161, 10);
    db.prepare(`INSERT INTO FCT_RaceTech VALUES (?, ?, ?)`).run(161, 1, 909);
    db.prepare(`INSERT INTO FCT_RaceTech VALUES (?, ?, ?)`).run(161, 2, 909);
    db.prepare(`INSERT INTO FCT_Commander VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      501, 161, 909, "Dr. Elena Vance", 3, 7, 701, 5, 0,
    );
    db.prepare(`INSERT INTO FCT_CommanderBonuses VALUES (?, ?, ?, ?)`).run(501, 3, 1.25, 161);
    db.prepare(`INSERT INTO FCT_ResearchProject VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      701, 161, 1, 909, 52443, 10, 5, 2500, 0,
    );
    db.prepare(`INSERT INTO FCT_ResearchQueue VALUES (?, ?, ?, ?, ?)`).run(161, 52443, 2, 701, 1);

    // Mineral Economy ledger (Duranium: +5000 mining, -8000 construction => net -3000/yr, stockpile 20000 => 6.7y)
    db.prepare(`INSERT INTO DIM_MineralDataType VALUES (?, ?, ?, ?)`).run(1, 1, 10, "Mining");
    db.prepare(`INSERT INTO DIM_MineralDataType VALUES (?, ?, ?, ?)`).run(4, 0, 100, "Construction");
    db.prepare(`INSERT INTO FCT_RaceMineralData VALUES (?, ?, ?, ?, ?, ?, ?)`).run(909, 161, 52443, 1, 1, 90000, 5000);
    db.prepare(`INSERT INTO FCT_RaceMineralData VALUES (?, ?, ?, ?, ?, ?, ?)`).run(909, 161, 52443, 1, 4, 95000, 8000);

    // Production & Shipyards
    db.prepare(`INSERT INTO FCT_IndustrialProjects VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      1, 161, 909, 52443, 0, 50, 0.4, 120, 60, "Infrastructure", 0, 0,
    );
    db.prepare(`INSERT INTO FCT_Shipyard VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      10, 161, 909, 52443, 1, "Orbital Foundry", 2, 5000, 1, 0, 0, 0, 0, 0,
    );
    db.prepare(`INSERT INTO FCT_ShipyardTask VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      20, 161, 909, 52443, 10, 0, 1, 1000, 450, 0, "IMS Vanguard",
    );

    // Civilian Economy
    db.prepare(`INSERT INTO FCT_ShippingLines VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      301, 161, 909, "Aurelius Freight Group", "Aurelius", 0, 4200, 120, 2500,
    );
    db.prepare(`INSERT INTO FCT_ShippingWealthData VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      161, 301, 0, 1, 0, 0, 350, 95000,
    );
    db.prepare(`INSERT INTO FCT_PopInstallationDemand VALUES (?, ?, ?, ?, ?, ?)`).run(
      52443, 3, 5000, 1, 161, 0,
    );

    // Alien Intel (951 contacted by 909, 950 NOT contacted!)
    db.prepare(`INSERT INTO FCT_AlienRace VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      951, 909, 161, "Vanguard", 90000, 1, "VAN", 0, 0,
    );
    db.prepare(`INSERT INTO FCT_AlienClass VALUES (?, ?, ?, ?)`).run(8001, 951, 161, 909);
    db.prepare(`INSERT INTO FCT_AlienShip VALUES (?, ?, ?, ?, ?, ?)`).run(161, 951, 8001, 909, 88001, 0);

    // Event types & GameLog
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(2, "Ship Construction");
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(60, "Research Completed");
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(141, "New Mineral Deposit");
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(147, "New Alien Race");
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(372, "Unassigned Experience");
    db.prepare(`INSERT INTO DIM_EventType VALUES (?, ?)`).run(382, "Game Saved");

    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      1, 161, 909, 0, 50000, 2, "IMS Discovery constructed at Earth", 1, 52443,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      2, 161, 909, 0, 80000, 60, "Research completed on Trans-Newtonian Technology", 1, 52443,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      3, 161, 909, 0, 90000, 382, "Game Saved", 0, 0,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      4, 161, 909, 0, 91000, 372, "Routine officer experience tick", 0, 0,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      5, 161, 909, 1, 95000, 147, "SM-only spoiler event", 2, 0,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      6, 161, 950, 0, 96000, 2, "NPR Secret Flagship constructed", 2, 95001,
    );
    db.prepare(`INSERT INTO FCT_GameLog VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      7, 999, 9901, 0, 40000, 2, "Other game ship built", 3, 0,
    );

    // Wealth History
    db.prepare(`INSERT INTO FCT_WealthHistory VALUES (?, ?, ?, ?)`).run(161, 909, 50000, 12000);
    db.prepare(`INSERT INTO FCT_WealthHistory VALUES (?, ?, ?, ?)`).run(161, 909, 100000, 15000);
    db.prepare(`INSERT INTO FCT_WealthHistory VALUES (?, ?, ?, ?)`).run(161, 950, 100000, 99999);
  } finally {
    db.close();
  }
}

export function advanceSyntheticTurn(dbPath: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    db.prepare(`UPDATE FCT_Game SET GameTime = ? WHERE GameID = 161`).run(200000);
    db.prepare(`UPDATE FCT_Race SET WealthPoints = ? WHERE GameID = 161 AND RaceID = 909`).run(18500);

    // Add newly charted system, new colony, new ship, and newly contacted alien race
    db.prepare(`INSERT INTO FCT_System VALUES (?, ?, ?)`).run(4, 161, 3);
    db.prepare(`INSERT INTO FCT_RaceSysSurvey VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      161, 909, 4, "Alpha Centauri", "02 January 2000", 150000, 0, 0, 40, -10,
    );
    db.prepare(`INSERT INTO FCT_SystemBody VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      12, 1, 161, "Luna", 0.002, 1737, 0.16, 220,
    );
    db.prepare(`INSERT INTO FCT_Population (PopulationID, GameID, RaceID, PopName, Capital, Population, Efficiency, UnrestPoints, FuelStockpile, MaintenanceStockpile, SystemID, SystemBodyID, Duranium) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      52447, 161, 909, "Luna", 0, 1.2, 1.0, 0, 0, 0, 1, 12, 500,
    );
    db.prepare(`INSERT INTO FCT_Ship VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      103, 161, 100, "IMS Pioneer", 180000, 0, 44000, 1, 53, 909, 1, 0,
    );
    db.prepare(`INSERT INTO FCT_AlienRace VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      952, 909, 161, "Archon Collective", 190000, 1, "ARC", 0, 0,
    );
    db.prepare(`INSERT INTO FCT_WealthHistory VALUES (?, ?, ?, ?)`).run(161, 909, 200000, 18500);
  } finally {
    db.close();
  }
}
