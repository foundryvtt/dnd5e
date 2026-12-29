import ChatLog5e from "./applications/chat-log.mjs";
import CompendiumBrowser from "./applications/compendium-browser.mjs";
import BastionSettingsConfig from "./applications/settings/bastion-settings.mjs";
import CalendarSettingsConfig from "./applications/settings/calendar-settings.mjs";
import CombatSettingsConfig from "./applications/settings/combat-settings.mjs";
import CompendiumBrowserSettingsConfig from "./applications/settings/compendium-browser-settings.mjs";
import VariantRulesSettingsConfig from "./applications/settings/variant-rules-settings.mjs";
import VisibilitySettingsConfig from "./applications/settings/visibility-settings.mjs";
import BastionSetting from "./data/settings/bastion-setting.mjs";
import { CalendarConfigSetting, CalendarPreferencesSetting } from "./data/settings/calendar-setting.mjs";
import PrimaryPartySetting from "./data/settings/primary-party-setting.mjs";
import TransformationSetting from "./data/settings/transformation-setting.mjs";
import * as LEGACY from "./config-legacy.mjs";

const { ArrayField, NumberField, StringField } = foundry.data.fields;

/**
 * Register all of the system's keybindings.
 */
export function registerSystemKeybindings() {
  game.keybindings.register("dnd5e", "skipDialogNormal", {
    name: "KEYBINDINGS.DND5E.SkipDialogNormal",
    editable: [{ key: "ShiftLeft" }, { key: "ShiftRight" }]
  });

  game.keybindings.register("dnd5e", "skipDialogAdvantage", {
    name: "KEYBINDINGS.DND5E.SkipDialogAdvantage",
    editable: [{ key: "AltLeft" }, { key: "AltRight" }]
  });

  game.keybindings.register("dnd5e", "skipDialogDisadvantage", {
    name: "KEYBINDINGS.DND5E.SkipDialogDisadvantage",
    editable: [{ key: "ControlLeft" }, { key: "ControlRight" }, { key: "OsLeft" }, { key: "OsRight" }]
  });

  game.keybindings.register("dnd5e", "dragCopy", {
    name: "KEYBINDINGS.DND5E.DragCopy",
    editable: [{ key: "ControlLeft" }, { key: "ControlRight" }, { key: "AltLeft" }, { key: "AltRight" }]
  });

  game.keybindings.register("dnd5e", "dragMove", {
    name: "KEYBINDINGS.DND5E.DragMove",
    editable: [{ key: "ShiftLeft" }, { key: "ShiftRight" }, { key: "OsLeft" }, { key: "OsRight" }]
  });

  game.keybindings.register("dnd5e", "toggleSheetMode", {
    name: "KEYBINDINGS.DND5E.ToggleSheetMode",
    editable: [{ key: "KeyE", modifiers: ["Shift"] }],
    onDown: () => {
      const app = ui.activeWindow;
      if ( !app?.rendered || !app.changeMode || !app.isEditable ) return false;
      app.changeMode();
      return true;
    }
  });

  game.keybindings.register("dnd5e", "openCompendiumBrowser", {
    name: "KEYBINDINGS.DND5E.OpenCompendiumBrowser",
    editable: [{ key: "KeyB", modifiers: ["Shift"] }],
    onDown: () => {
      const existing = Array.from(foundry.applications.instances.values())
        .find(app => app instanceof CompendiumBrowser && app.rendered);
      if ( existing ) existing.bringToFront();
      else new CompendiumBrowser().render({ force: true });
      return true;
    }
  });
}

/* -------------------------------------------- */

/**
 * Register all of the system's settings.
 */
export function registerSystemSettings() {
  // Internal System Migration Version
  game.settings.register("dnd5e", "systemMigrationVersion", {
    name: "System Migration Version",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  // Track whether this the first time the GM has launched this world
  game.settings.register("dnd5e", "firstRun", {
    scope: "world",
    config: false,
    default: true,
    type: Boolean
  });

  // Polymorph Settings
  game.settings.register("dnd5e", "transformationSettings", {
    scope: "client",
    config: false,
    type: TransformationSetting
  });

  // Rules version
  game.settings.register("dnd5e", "rulesVersion", {
    name: "SETTINGS.DND5E.RULESVERSION.Name",
    hint: "SETTINGS.DND5E.RULESVERSION.Hint",
    scope: "world",
    config: true,
    default: "modern",
    type: String,
    choices: {
      modern: "SETTINGS.DND5E.RULESVERSION.Modern",
      legacy: "SETTINGS.DND5E.RULESVERSION.Legacy"
    },
    requiresReload: true
  });

  // Movement automation
  game.settings.register("dnd5e", "movementAutomation", {
    name: "SETTINGS.DND5E.AUTOMATION.Movement.Name",
    hint: "SETTINGS.DND5E.AUTOMATION.Movement.Hint",
    scope: "world",
    config: true,
    default: "full",
    type: String,
    choices: {
      full: "SETTINGS.DND5E.AUTOMATION.Movement.Full",
      noBlocking: "SETTINGS.DND5E.AUTOMATION.Movement.NoBlocking",
      none: "SETTINGS.DND5E.AUTOMATION.Movement.None"
    }
  });

  // Falling automation
  game.settings.register("dnd5e", "disableFalling", {
    config: true,
    default: false,
    hint: "SETTINGS.DND5E.AUTOMATION.Falling.Hint",
    name: "SETTINGS.DND5E.AUTOMATION.Falling.Name",
    scope: "world",
    type: Boolean
  });

  // Token size sync
  game.settings.register("dnd5e", "tokenSizeSync", {
    name: "SETTINGS.DND5E.AUTOMATION.Autosize.Name",
    hint: "SETTINGS.DND5E.AUTOMATION.Autosize.Hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean,
    requiresReload: true
  });

  // Sense-to-token vision sync
  game.settings.register("dnd5e", "senseVisionSync", {
    name: "SETTINGS.DND5E.AUTOMATION.SenseVision.Name",
    hint: "SETTINGS.DND5E.AUTOMATION.SenseVision.Hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean,
    onChange: () => {
      if ( canvas?.ready ) canvas.draw();
    }
  });

  // Allow rotating square templates
  game.settings.register("dnd5e", "gridAlignedSquareTemplates", {
    name: "SETTINGS.5eGridAlignedSquareTemplatesN",
    hint: "SETTINGS.5eGridAlignedSquareTemplatesL",
    scope: "world",
    config: true,
    default: true,
    type: Boolean
  });

  // Loyalty
  game.settings.register("dnd5e", "loyaltyScore", {
    name: "SETTINGS.DND5E.LOYALTY.Name",
    hint: "SETTINGS.DND5E.LOYALTY.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean
  });

  // Piety
  game.settings.register("dnd5e", "pietyScore", {
    name: "SETTINGS.DND5E.PIETY.Name",
    hint: "SETTINGS.DND5E.PIETY.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean
  });

  // Renown
  game.settings.register("dnd5e", "renownScore", {
    name: "SETTINGS.DND5E.RENOWN.Name",
    hint: "SETTINGS.DND5E.RENOWN.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean
  });

  // Disable Advancements
  game.settings.register("dnd5e", "disableAdvancements", {
    name: "SETTINGS.5eNoAdvancementsN",
    hint: "SETTINGS.5eNoAdvancementsL",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Disable Concentration Tracking
  game.settings.register("dnd5e", "disableConcentration", {
    name: "SETTINGS.5eNoConcentrationN",
    hint: "SETTINGS.5eNoConcentrationL",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Disable Condition Automation
  game.settings.register("dnd5e", "disableConditions", {
    name: "SETTINGS.5eNoConditionsN",
    hint: "SETTINGS.5eNoConditionsL",
    scope: "world",
    config: true,
    default: game.settings.storage.get("world")?.find(s => s.key === "dnd5e.disableExhaustion")?.value ?? false,
    type: Boolean,
    requiresReload: true
  });

  // Chat card summaries
  game.settings.register("dnd5e", "chatCardSummary", {
    config: true,
    default: true,
    hint: "SETTINGS.DND5E.SUMMARIZECHAT.Hint",
    name: "SETTINGS.DND5E.SUMMARIZECHAT.Name",
    scope: "client",
    type: Boolean
  });

  // Collapse Item Cards (by default)
  game.settings.register("dnd5e", "autoCollapseItemCards", {
    name: "SETTINGS.5eAutoCollapseCardN",
    hint: "SETTINGS.5eAutoCollapseCardL",
    scope: "client",
    config: true,
    default: false,
    type: Boolean,
    onChange: s => {
      ui.chat.render();
    }
  });

  // Collapse Chat Card Trays
  game.settings.register("dnd5e", "autoCollapseChatTrays", {
    name: "SETTINGS.DND5E.COLLAPSETRAYS.Name",
    hint: "SETTINGS.DND5E.COLLAPSETRAYS.Hint",
    scope: "client",
    config: true,
    default: "older",
    type: String,
    choices: {
      manual: "SETTINGS.DND5E.COLLAPSETRAYS.Manual",
      never: "SETTINGS.DND5E.COLLAPSETRAYS.Never",
      older: "SETTINGS.DND5E.COLLAPSETRAYS.Older",
      always: "SETTINGS.DND5E.COLLAPSETRAYS.Always"
    }
  });

  // Chat log theme
  game.settings.register("dnd5e", "chatLogTheme", {
    config: true,
    hint: "SETTINGS.DND5E.CHATLOG.Hint",
    name: "SETTINGS.DND5E.CHATLOG.Name",
    onChange: () => ChatLog5e.applyTheme(),
    scope: "client",
    type: new foundry.data.fields.StringField({
      blank: true,
      choices: {
        "": "SETTINGS.DND5E.CHATLOG.Options.blank",
        dark: "SETTINGS.DND5E.CHATLOG.Options.dark",
        light: "SETTINGS.DND5E.CHATLOG.Options.light"
      },
      initial: "",
      required: true
    })
  });

  // Allow Players to Reroll Ability Scores
  game.settings.register("dnd5e", "allowAbilityRerolls", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowAbilityRerolls.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowAbilityRerolls.Hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Allow Player use of Damage Application Tray
  game.settings.register("dnd5e", "allowPlayerDamageTray", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowDamage.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowDamage.Hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Allow Player use of Effect Application Tray
  game.settings.register("dnd5e", "allowPlayerEffectsTray", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowEffects.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowEffects.Hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Allow Rests from Sheet
  game.settings.register("dnd5e", "allowRests", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowRests.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowRests.Hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean
  });

  // Allow Polymorphing
  game.settings.register("dnd5e", "allowPolymorphing", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowTransformation.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowTransformation.Hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Allow Summoning
  game.settings.register("dnd5e", "allowSummoning", {
    name: "SETTINGS.DND5E.PERMISSIONS.AllowSummoning.Name",
    hint: "SETTINGS.DND5E.PERMISSIONS.AllowSummoning.Hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean
  });

  // Metric Length Weights
  game.settings.register("dnd5e", "metricLengthUnits", {
    name: "SETTINGS.DND5E.METRIC.LengthUnits.Name",
    hint: "SETTINGS.DND5E.METRIC.LengthUnits.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true
  });

  // Metric Volume Weights
  game.settings.register("dnd5e", "metricVolumeUnits", {
    name: "SETTINGS.DND5E.METRIC.VolumeUnits.Name",
    hint: "SETTINGS.DND5E.METRIC.VolumeUnits.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true
  });

  // Metric Unit Weights
  game.settings.register("dnd5e", "metricWeightUnits", {
    name: "SETTINGS.DND5E.METRIC.WeightUnits.Name",
    hint: "SETTINGS.DND5E.METRIC.WeightUnits.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true
  });

  // Strict validation
  game.settings.register("dnd5e", "strictValidation", {
    scope: "world",
    config: false,
    type: Boolean,
    default: true
  });

  // Compendium Browser source exclusion
  game.settings.registerMenu("dnd5e", "packSourceConfiguration", {
    name: "DND5E.CompendiumBrowser.Sources.Name",
    label: "DND5E.CompendiumBrowser.Sources.Label",
    hint: "DND5E.CompendiumBrowser.Sources.Hint",
    icon: "fas fa-book-open-reader",
    type: CompendiumBrowserSettingsConfig,
    restricted: true
  });

  game.settings.register("dnd5e", "packSourceConfiguration", {
    name: "Pack Source Configuration",
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => {
      // Refresh all open Compendium Browser instances when source configuration changes
      foundry.applications.instances.forEach(app => {
        if ( app instanceof CompendiumBrowser ) {
          app.render({ parts: ["results", "filters"], changedTab: true });
        }
      });
    }
  });

  // Bastions
  game.settings.registerMenu("dnd5e", "bastionConfiguration", {
    name: "DND5E.Bastion.Configuration.Name",
    label: "DND5E.Bastion.Configuration.Label",
    hint: "DND5E.Bastion.Configuration.Hint",
    icon: "fas fa-chess-rook",
    type: BastionSettingsConfig,
    restricted: true
  });

  game.settings.register("dnd5e", "bastionConfiguration", {
    name: "Bastion Configuration",
    scope: "world",
    config: false,
    type: BastionSetting,
    default: {
      button: false,
      enabled: false,
      duration: 7
    },
    onChange: () => game.dnd5e.bastion.initializeUI()
  });

  game.settings.register("dnd5e", "bastionTurns", {
    name: "Bastion Turns",
    scope: "world",
    config: false,
    type: new ArrayField(new NumberField())
  });

  // Calendar Settings
  game.settings.registerMenu("dnd5e", "calendarConfiguration", {
    name: "DND5E.CALENDAR.Configuration.Name",
    label: "DND5E.CALENDAR.Configuration.Label",
    hint: "DND5E.CALENDAR.Configuration.Hint",
    icon: "fas fa-calendar-days",
    type: CalendarSettingsConfig
  });

  game.settings.register("dnd5e", "calendar", {
    name: "DND5E.CALENDAR.FIELDS.calendar.label",
    hint: "DND5E.CALENDAR.FIELDS.calendar.hint",
    scope: "world",
    config: false,
    type: new StringField({
      required: true, blank: false, initial: "gregorian", choices: () => Object.fromEntries(
        CONFIG.DND5E.calendar.calendars.map(({ value, label }) => [value, label])
      )
    }),
    requiresReload: true
  });

  game.settings.register("dnd5e", "calendarConfig", {
    name: "Calendar Configuration",
    scope: "world",
    config: false,
    type: CalendarConfigSetting,
    onChange: () => {
      dnd5e.bastion.initializeUI();
      dnd5e.ui.calendar?.onUpdateSettings?.();
    }
  });

  game.settings.register("dnd5e", "calendarPreferences", {
    name: "Calendar Preferences",
    scope: "user",
    config: false,
    type: CalendarPreferencesSetting,
    onChange: () => dnd5e.ui.calendar?.onUpdateSettings?.()
  });

  // Combat Settings
  game.settings.registerMenu("dnd5e", "combatConfiguration", {
    name: "SETTINGS.DND5E.COMBAT.Name",
    label: "SETTINGS.DND5E.COMBAT.Label",
    hint: "SETTINGS.DND5E.COMBAT.Hint",
    icon: "fas fa-explosion",
    type: CombatSettingsConfig,
    restricted: true
  });

  game.settings.register("dnd5e", "autoRecharge", {
    name: "SETTINGS.DND5E.NPCS.AutoRecharge.Name",
    hint: "SETTINGS.DND5E.NPCS.AutoRecharge.Hint",
    scope: "world",
    config: false,
    default: "no",
    type: String,
    choices: {
      no: "SETTINGS.DND5E.NPCS.AutoRecharge.No",
      silent: "SETTINGS.DND5E.NPCS.AutoRecharge.Silent",
      yes: "SETTINGS.DND5E.NPCS.AutoRecharge.Yes"
    }
  });

  game.settings.register("dnd5e", "autoRollNPCHP", {
    name: "SETTINGS.DND5E.NPCS.AutoRollNPCHP.Name",
    hint: "SETTINGS.DND5E.NPCS.AutoRollNPCHP.Hint",
    scope: "world",
    config: false,
    default: "no",
    type: String,
    choices: {
      no: "SETTINGS.DND5E.NPCS.AutoRollNPCHP.No",
      silent: "SETTINGS.DND5E.NPCS.AutoRollNPCHP.Silent",
      yes: "SETTINGS.DND5E.NPCS.AutoRollNPCHP.Yes"
    }
  });

  game.settings.register("dnd5e", "criticalDamageModifiers", {
    name: "SETTINGS.DND5E.CRITICAL.MultiplyModifiers.Name",
    hint: "SETTINGS.DND5E.CRITICAL.MultiplyModifiers.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register("dnd5e", "criticalDamageMaxDice", {
    name: "SETTINGS.DND5E.CRITICAL.MaxDice.Name",
    hint: "SETTINGS.DND5E.CRITICAL.MaxDice.Hint",
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register("dnd5e", "encounterPlacementBehavior", {
    name: "SETTINGS.DND5E.ENCOUNTERS.EncounterPlacementBehavior.Name",
    hint: "SETTINGS.DND5E.ENCOUNTERS.EncounterPlacementBehavior.Hint",
    scope: "world",
    config: false,
    default: "none",
    type: String,
    choices: {
      none: "SETTINGS.DND5E.ENCOUNTERS.EncounterPlacementBehavior.None",
      createCombatants: "SETTINGS.DND5E.ENCOUNTERS.EncounterPlacementBehavior.CreateCombatants",
      rollInitiative: "SETTINGS.DND5E.ENCOUNTERS.EncounterPlacementBehavior.RollInitiative"
    }
  });

  game.settings.register("dnd5e", "initiativeDexTiebreaker", {
    name: "SETTINGS.DND5E.COMBAT.DexTiebreaker.Name",
    hint: "SETTINGS.DND5E.COMBAT.DexTiebreaker.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean
  });

  game.settings.register("dnd5e", "initiativeGroupCombatants", {
    name: "SETTINGS.DND5E.COMBAT.InitiativeGroupCombatants.Name",
    hint: "SETTINGS.DND5E.COMBAT.InitiativeGroupCombatants.Hint",
    scope: "world",
    config: false,
    default: true,
    type: Boolean
  });

  game.settings.register("dnd5e", "initiativeGroupRoll", {
    name: "SETTINGS.DND5E.COMBAT.InitiativeGroupRoll.Name",
    hint: "SETTINGS.DND5E.COMBAT.InitiativeGroupRoll.Hint",
    scope: "world",
    config: false,
    default: true,
    type: Boolean
  });

  game.settings.register("dnd5e", "initiativeScore", {
    name: "SETTINGS.DND5E.COMBAT.InitiativeScore.Name",
    hint: "SETTINGS.DND5E.COMBAT.InitiativeScore.Hint",
    scope: "world",
    config: false,
    default: "none",
    type: String,
    choices: {
      none: "SETTINGS.DND5E.COMBAT.InitiativeScore.None",
      npcs: "SETTINGS.DND5E.COMBAT.InitiativeScore.NPCs",
      all: "SETTINGS.DND5E.COMBAT.InitiativeScore.All"
    }
  });

  game.settings.register("dnd5e", "autoApplyDowned", {
    name: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.Name",
    hint: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.Hint",
    scope: "world",
    config: false,
    default: "none",
    type: String,
    choices: {
      none: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.None",
      deadOnly: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.DeadOnly",
      npcs: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.NPCs",
      all: "SETTINGS.DND5E.COMBAT.AutoApplyDowned.All"
    }
  });

  // Variant Rules
  game.settings.registerMenu("dnd5e", "variantRulesConfiguration", {
    name: "SETTINGS.DND5E.VARIANT.Name",
    label: "SETTINGS.DND5E.VARIANT.Label",
    hint: "SETTINGS.DND5E.VARIANT.Hint",
    icon: "fas fa-list-check",
    type: VariantRulesSettingsConfig,
    restricted: true
  });

  game.settings.register("dnd5e", "allowFeats", {
    name: "SETTINGS.DND5E.VARIANT.AllowFeats.Name",
    hint: "SETTINGS.DND5E.VARIANT.AllowFeats.Hint",
    scope: "world",
    config: false,
    default: true,
    type: Boolean
  });

  game.settings.register("dnd5e", "currencyWeight", {
    name: "SETTINGS.DND5E.VARIANT.CurrencyWeight.Name",
    hint: "SETTINGS.DND5E.VARIANT.CurrencyWeight.Hint",
    scope: "world",
    config: false,
    default: true,
    type: Boolean
  });

  game.settings.register("dnd5e", "encumbrance", {
    name: "SETTINGS.DND5E.VARIANT.Encumbrance.Name",
    hint: "SETTINGS.DND5E.VARIANT.Encumbrance.Hint",
    scope: "world",
    config: false,
    default: "none",
    type: String,
    choices: {
      none: "SETTINGS.DND5E.VARIANT.Encumbrance.None",
      normal: "SETTINGS.DND5E.VARIANT.Encumbrance.Normal",
      variant: "SETTINGS.DND5E.VARIANT.Encumbrance.Variant"
    }
  });

  game.settings.register("dnd5e", "honorScore", {
    name: "SETTINGS.DND5E.VARIANT.HonorScore.Name",
    hint: "SETTINGS.DND5E.VARIANT.HonorScore.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean,
    requiresReload: true
  });

  game.settings.register("dnd5e", "levelingMode", {
    name: "SETTINGS.DND5E.VARIANT.LevelingMode.Name",
    hint: "SETTINGS.DND5E.VARIANT.LevelingMode.Hint",
    scope: "world",
    config: false,
    default: "xpBoons",
    type: String,
    choices: {
      noxp: "SETTINGS.DND5E.VARIANT.LevelingMode.NoXP",
      xp: "SETTINGS.DND5E.VARIANT.LevelingMode.XP",
      xpBoons: "SETTINGS.DND5E.VARIANT.LevelingMode.XPBoons"
    }
  });

  game.settings.register("dnd5e", "proficiencyModifier", {
    name: "SETTINGS.DND5E.VARIANT.ProficiencyModifier.Name",
    hint: "SETTINGS.DND5E.VARIANT.ProficiencyModifier.Hint",
    scope: "world",
    config: false,
    default: "bonus",
    type: String,
    choices: {
      bonus: "SETTINGS.DND5E.VARIANT.ProficiencyModifier.Bonus",
      dice: "SETTINGS.DND5E.VARIANT.ProficiencyModifier.Dice"
    }
  });

  game.settings.register("dnd5e", "restVariant", {
    name: "SETTINGS.DND5E.VARIANT.Rest.Name",
    hint: "SETTINGS.DND5E.VARIANT.Rest.Hint",
    scope: "world",
    config: false,
    default: "normal",
    type: String,
    choices: {
      normal: "SETTINGS.DND5E.VARIANT.Rest.Normal",
      gritty: "SETTINGS.DND5E.VARIANT.Rest.Gritty",
      epic: "SETTINGS.DND5E.VARIANT.Rest.Epic"
    }
  });

  game.settings.register("dnd5e", "sanityScore", {
    name: "SETTINGS.DND5E.VARIANT.SanityScore.Name",
    hint: "SETTINGS.DND5E.VARIANT.SanityScore.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean,
    requiresReload: true
  });

  // Visibility Settings
  game.settings.registerMenu("dnd5e", "visibilityConfiguration", {
    name: "SETTINGS.DND5E.VISIBILITY.Name",
    label: "SETTINGS.DND5E.VISIBILITY.Label",
    hint: "SETTINGS.DND5E.VISIBILITY.Hint",
    icon: "fas fa-eye",
    type: VisibilitySettingsConfig,
    restricted: true
  });

  game.settings.register("dnd5e", "attackRollVisibility", {
    name: "SETTINGS.DND5E.VISIBILITY.Attack.Name",
    hint: "SETTINGS.DND5E.VISIBILITY.Attack.Hint",
    scope: "world",
    config: false,
    default: "none",
    type: String,
    choices: {
      all: "SETTINGS.DND5E.VISIBILITY.Attack.All",
      hideAC: "SETTINGS.DND5E.VISIBILITY.Attack.HideAC",
      none: "SETTINGS.DND5E.VISIBILITY.Attack.None"
    }
  });

  game.settings.register("dnd5e", "bloodied", {
    name: "SETTINGS.DND5E.BLOODIED.Name",
    hint: "SETTINGS.DND5E.BLOODIED.Hint",
    scope: "world",
    config: false,
    default: "player",
    type: String,
    choices: {
      all: "SETTINGS.DND5E.BLOODIED.All",
      player: "SETTINGS.DND5E.BLOODIED.Player",
      none: "SETTINGS.DND5E.BLOODIED.None"
    }
  });

  game.settings.register("dnd5e", "challengeVisibility", {
    name: "SETTINGS.DND5E.VISIBILITY.Challenge.Name",
    hint: "SETTINGS.DND5E.VISIBILITY.Challenge.Hint",
    scope: "world",
    config: false,
    default: "player",
    type: String,
    choices: {
      all: "SETTINGS.DND5E.VISIBILITY.Challenge.All",
      player: "SETTINGS.DND5E.VISIBILITY.Challenge.Player",
      none: "SETTINGS.DND5E.VISIBILITY.Challenge.None"
    }
  });

  game.settings.register("dnd5e", "concealItemDescriptions", {
    name: "SETTINGS.DND5E.VISIBILITY.ItemDescriptions.Name",
    hint: "SETTINGS.DND5E.VISIBILITY.ItemDescriptions.Hint",
    scope: "world",
    config: false,
    default: false,
    type: Boolean
  });

  // Primary Group
  game.settings.register("dnd5e", "primaryParty", {
    name: "Primary Party",
    scope: "world",
    config: false,
    default: null,
    type: PrimaryPartySetting,
    onChange: s => ui.actors.render()
  });

  // Control hints
  game.settings.register("dnd5e", "controlHints", {
    name: "DND5E.Controls.Name",
    hint: "DND5E.Controls.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  // NPC sheet default skills
  game.settings.register("dnd5e", "defaultSkills", {
    name: "SETTINGS.DND5E.DEFAULTSKILLS.Name",
    hint: "SETTINGS.DND5E.DEFAULTSKILLS.Hint",
    type: new foundry.data.fields.SetField(
      new foundry.data.fields.StringField({
        choices: () => CONFIG.DND5E.skills
      })
    ),
    default: [],
    config: true
  });

  cacheSettings();
}

/* -------------------------------------------- */

/**
 * Cache various World settings to improve performance.
 */
function cacheSettings() {
  dnd5e.settings = {};
  for ( const setting of game.settings.settings.values() ) {
    const { key, namespace, onChange, requiresReload, scope } = setting;
    if ( (scope !== "world") || (namespace !== "dnd5e") ) continue;
    dnd5e.settings[key] = game.settings.get(namespace, key);
    if ( !requiresReload ) setting.onChange = (value, ...args) => {
      dnd5e.settings[key] = value;
      onChange?.(value, ...args);
    };
  }
}

/* -------------------------------------------- */

/**
 * Register additional settings after modules have had a chance to initialize to give them a chance to modify choices.
 */
export function registerDeferredSettings() {
  game.settings.register("dnd5e", "defaultDocumentSubtypes", {
    name: "Default Document Subtypes",
    scope: "client",
    config: false,
    type: Object,
    default: { Actor: game.user.isGM ? "npc" : "character", Item: "feat" }
  });

  matchMedia("(prefers-contrast: more)").addEventListener("change", setThemeFlags);
  setThemeFlags();
}

/* -------------------------------------------- */

/**
 * Update configuration data when legacy rules are set.
 */
export function applyLegacyRules() {
  const DND5E = CONFIG.DND5E;

  // Set half-casters to round down.
  DND5E.spellcasting.spell.progression.half.roundUp = false;

  // Adjust Wild Shape and Polymorph presets.
  for ( const preset of ["polymorph", "wildshape"] ) {
    DND5E.transformation.presets[preset].settings.keep.delete("hp");
    DND5E.transformation.presets[preset].settings.keep.delete("languages");
    DND5E.transformation.presets[preset].settings.keep.delete("type");
    delete DND5E.transformation.presets[preset].settings.minimumAC;
    delete DND5E.transformation.presets[preset].settings.spellLists;
    delete DND5E.transformation.presets[preset].settings.tempFormula;
  }

  // Adjust language categories.
  delete DND5E.languages.standard.children.sign;
  DND5E.languages.exotic.children.draconic = DND5E.languages.standard.children.draconic;
  delete DND5E.languages.standard.children.draconic;
  DND5E.languages.cant = DND5E.languages.exotic.children.cant;
  delete DND5E.languages.exotic.children.cant;
  DND5E.languages.druidic = DND5E.languages.exotic.children.druidic;
  delete DND5E.languages.exotic.children.druidic;

  // Stunned stops movement in legacy & surprised doesn't provide initiative disadvantage.
  DND5E.conditionEffects.noMovement.add("stunned");
  DND5E.conditionEffects.initiativeAdvantage.delete("invisible");
  DND5E.conditionEffects.initiativeDisadvantage.delete("incapacitated");
  DND5E.conditionEffects.initiativeDisadvantage.delete("surprised");

  // Add exhaustion effects.
  DND5E.conditionEffects.noMovement.add("exhaustion-5");
  DND5E.conditionEffects.halfMovement.add("exhaustion-2");
  DND5E.conditionEffects.halfHealth.add("exhaustion-4");
  DND5E.conditionEffects.abilityCheckDisadvantage.add("exhaustion-1");
  DND5E.conditionEffects.abilitySaveDisadvantage.add("exhaustion-3");
  DND5E.conditionEffects.attackDisadvantage.add("exhaustion-3");
  delete DND5E.conditionTypes.exhaustion.reduction;

  // Incapacitated creatures within 2 size categories still cannot be moved through in legacy
  delete DND5E.conditionTypes.incapacitated.neverBlockMovement;

  // Adjust HD recovery on rest
  DND5E.restTypes.long.hitDiceFraction = 0.5;

  // Adjust references.
  Object.assign(DND5E.rules, LEGACY.RULES);
  for ( const [cat, value] of Object.entries(LEGACY.REFERENCES) ) {
    Object.entries(value).forEach(([k, v]) => DND5E[cat][k].reference = v);
  }

  // Adjust base item IDs.
  for ( const [cat, value] of Object.entries(LEGACY.IDS) ) {
    if ( cat === "focusTypes" ) Object.entries(value).forEach(([k, v]) => DND5E[cat][k].itemIds = v);
    else if ( cat === "tools" ) Object.entries(value).forEach(([k, v]) => DND5E[cat][k].id = v);
    else DND5E[cat] = value;
  }

  // Swap spell lists.
  DND5E.SPELL_LISTS = LEGACY.SPELL_LISTS;
}

/* -------------------------------------------- */

/**
 * Disable condition automation if applicable.
 */
export function disableConditionAutomation() {
  const DND5E = CONFIG.DND5E;

  // Roll and speed reductions (modern) and death at maximum level.
  for ( const condition of Object.values(DND5E.conditionTypes) ) {
    delete condition.reduction;
    delete condition.conditions;
  }

  for ( const effects of Object.values(DND5E.conditionEffects) ) {
    for ( const key of effects ) {
      if ( !(key in DND5E.encumbrance.effects) ) effects.delete(key);
    }
  }

  // Exhaustion recovered on a long rest.
  delete DND5E.restTypes.long.exhaustionDelta;
}

/* -------------------------------------------- */

/**
 * Apply theming flag classes to the document body based on user preferences.
 */
export function setThemeFlags() {
  document.body.classList.toggle("dnd5e-flag-high-contrast", matchMedia("(prefers-contrast: more)").matches);
}
