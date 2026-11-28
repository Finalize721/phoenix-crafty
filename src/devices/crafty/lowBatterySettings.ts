import { createSignal } from "solid-js";

const STORAGE_KEY = "craftyLowBatteryProtection";

export const LOW_BATTERY_MIN_THRESHOLD = 1;
export const LOW_BATTERY_MAX_THRESHOLD = 99;
export const LOW_BATTERY_DEFAULT_THRESHOLD = 15;

export interface LowBatterySettings {
  threshold: number;
  warningEnabled: boolean;
  shutdownEnabled: boolean;
  experimentalVibration?: boolean;
}

export const DEFAULT_LOW_BATTERY_SETTINGS: LowBatterySettings = {
  threshold: LOW_BATTERY_DEFAULT_THRESHOLD,
  warningEnabled: false,
  shutdownEnabled: false,
  experimentalVibration: false,
};

export const isValidLowBatteryThreshold = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= LOW_BATTERY_MIN_THRESHOLD &&
  value <= LOW_BATTERY_MAX_THRESHOLD;

const parseSettings = (raw: string | null): LowBatterySettings => {
  if (!raw) return { ...DEFAULT_LOW_BATTERY_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<LowBatterySettings> & { visualWarning?: boolean };
    return {
      threshold: isValidLowBatteryThreshold(parsed.threshold)
        ? parsed.threshold
        : DEFAULT_LOW_BATTERY_SETTINGS.threshold,
      // Do not migrate old phone or locate warnings to the visual warning.
      warningEnabled: parsed.visualWarning === true && parsed.warningEnabled === true,
      shutdownEnabled: parsed.shutdownEnabled === true,
      experimentalVibration: parsed.experimentalVibration === true,
    };
  } catch {
    return { ...DEFAULT_LOW_BATTERY_SETTINGS };
  }
};

const readSettings = () => {
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY));
  } catch {
    return { ...DEFAULT_LOW_BATTERY_SETTINGS };
  }
};

const [settings, setSettings] = createSignal<LowBatterySettings>(
  readSettings()
);

export const getLowBatterySettings = settings;

const persist = (next: LowBatterySettings) => {
  setSettings(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, visualWarning: true }));
  } catch {
    // Keep the preference for this session if storage is unavailable.
  }
};

export const setLowBatteryThreshold = (threshold: number) => {
  if (!isValidLowBatteryThreshold(threshold)) return false;
  persist({ ...settings(), threshold });
  return true;
};

export const setLowBatteryWarningEnabled = (enabled: boolean) => {
  persist({ ...settings(), warningEnabled: enabled });
};

export const setLowBatteryShutdownEnabled = (enabled: boolean) => {
  persist({ ...settings(), shutdownEnabled: enabled });
};

export const setLowBatteryExperimentalVibration = (enabled: boolean) => {
  persist({ ...settings(), experimentalVibration: enabled });
};
