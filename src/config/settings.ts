/**
 * Settings System - Typed configuration schema with migration support
 * Manages all user preferences with validation and persistence
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// ============================================================================
// SETTINGS SCHEMA TYPES
// ============================================================================

export type GraphicsQuality = 'performance' | 'balanced' | 'quality' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type AntiAliasing = 'off' | 'fxaa' | 'taa';
export type ControlsScheme = 'classic' | 'southpaw' | 'claws' | 'split' | 'minimal' | 'custom';
export type ColorScheme = 'default' | 'high-contrast' | 'colorblind-protan' | 'colorblind-deutan' | 'colorblind-tritan';
export type Language = 'en' | 'de' | 'fr' | 'es' | 'ja' | 'ko' | 'zh';

export interface GraphicsSettings {
  qualityPreset: GraphicsQuality;
  resolutionScale: number; // 0.5 - 1.5
  vsync: boolean;
  maxFPS: number; // 30, 60, 120, 144, 0 (unlimited)
  
  // Post-processing
  bloom: { enabled: boolean; intensity: number; threshold: number; radius: number };
  ssao: { enabled: boolean; radius: number; bias: number; intensity: number; samples: number };
  filmGrain: { enabled: boolean; intensity: number };
  vignette: { enabled: boolean; intensity: number; smoothness: number };
  toneMapping: { enabled: boolean; exposure: number; mode: 'aces' | 'reinhard' | 'cineon' };
  fxaa: { enabled: boolean };
  taa: { enabled: boolean; jitter: number };
  
  // Shadows
  shadowQuality: ShadowQuality;
  shadowDistance: number;
  shadowResolution: number;
  csmCascades: number;
  csmFade: boolean;
  
  // Lighting
  iblEnabled: boolean;
  iblIntensity: number;
  lightProbesEnabled: boolean;
  probeResolution: number;
  
  // Materials
  parallaxMapping: boolean;
  clearcoatEnabled: boolean;
  iridescenceEnabled: boolean;
  transmissionEnabled: boolean;
  
  // Atmosphere
  volumetricFog: { enabled: boolean; density: number; heightFalloff: number };
  godRays: { enabled: boolean; intensity: number };
  particles: { enabled: boolean; maxCount: number; quality: 'low' | 'medium' | 'high' };
  
  // Advanced
  depthOfField: { enabled: boolean; focalDistance: number; focalLength: number; fstop: number };
  motionBlur: { enabled: boolean; intensity: number };
  chromaticAberration: { enabled: boolean; intensity: number };
}

export interface ControlsSettings {
  scheme: ControlsScheme;
  customLayout?: ControlsLayout;
  
  // Sensitivity
  lookSensitivity: number;
  moveSensitivity: number;
  invertY: boolean;
  invertX: boolean;
  
  // Gyroscope
  gyroEnabled: boolean;
  gyroSensitivity: number;
  gyroInvertY: boolean;
  gyroInvertX: boolean;
  
  // Haptics
  hapticsEnabled: boolean;
  hapticsIntensity: number;
  hapticsOnJump: boolean;
  hapticsOnSprint: boolean;
  hapticsOnCollision: boolean;
  
  // Behavior
  autoSprint: boolean;
  sprintThreshold: number;
  tapToJump: boolean;
  holdToSprint: boolean;
  doubleTapToSprint: boolean;
  
  // Accessibility
  largeTouchTargets: boolean;
  highContrastControls: boolean;
  showControlHints: boolean;
  vibrationOnError: boolean;
}

export interface ControlsLayout {
  zones: ControlZone[];
  globalScale: number;
  globalOpacity: number;
  hapticsEnabled: boolean;
}

export interface ControlZone {
  id: string;
  type: 'joystick' | 'touchpad' | 'button' | 'swipe';
  position: { x: number; y: number }; // 0-1 normalized
  size: { w: number; h: number };     // 0-1 normalized
  anchor: 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  opacity: number;
  scale: number;
  deadzone?: number;
  sensitivity?: number;
  haptics?: boolean;
  action?: 'move' | 'look' | 'jump' | 'sprint' | 'interact' | 'pause' | 'chat' | 'emote';
}

export interface AudioSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  ambienceVolume: number;
  voiceVolume: number;
  spatialAudio: boolean;
  dopplerEffect: boolean;
  muteOnFocusLoss: boolean;
  duckingEnabled: boolean;
}

export interface GameplaySettings {
  showPlayerNames: boolean;
  playerNameDistance: number;
  showRelicHints: boolean;
  showRelicProgress: boolean;
  autoInteract: boolean;
  parkourCheckpoints: boolean;
  fallDamage: boolean;
  showDamageNumbers: boolean;
  showXPGain: boolean;
  streamerMode: boolean;
  hideChat: boolean;
  hideEmotes: boolean;
}

export interface AccessibilitySettings {
  highContrast: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  colorBlindMode: ColorScheme;
  screenReaderHints: boolean;
  controlSize: number;
  focusIndicator: boolean;
  textToSpeech: boolean;
  speechToText: boolean;
  subtitles: boolean;
  subtitleSize: 'small' | 'medium' | 'large';
  subtitleBackground: boolean;
}

export interface InterfaceSettings {
  language: Language;
  theme: 'dark' | 'light' | 'system';
  hudScale: number;
  hudOpacity: number;
  showFPS: boolean;
  showPing: boolean;
  showServerInfo: boolean;
  compactMode: boolean;
  animationsEnabled: boolean;
  tooltipDelay: number;
}

export interface NetworkSettings {
  region: string;
  maxPing: number;
  autoReconnect: boolean;
  reconnectAttempts: number;
  reconnectDelay: number;
  predictiveMovement: boolean;
  interpolation: number;
}

export interface PrivacySettings {
  showOnlineStatus: boolean;
  allowFriendRequests: boolean;
  allowPartyInvites: boolean;
  allowTradeRequests: boolean;
  showInLeaderboards: boolean;
  sharePlaytime: boolean;
  dataCollection: boolean;
  crashReporting: boolean;
}

export interface AllSettings {
  graphics: GraphicsSettings;
  controls: ControlsSettings;
  audio: AudioSettings;
  gameplay: GameplaySettings;
  accessibility: AccessibilitySettings;
  interface: InterfaceSettings;
  network: NetworkSettings;
  privacy: PrivacySettings;
}

// ============================================================================
// DEFAULT SETTINGS
// ============================================================================

const defaultGraphicsSettings: GraphicsSettings = {
  qualityPreset: 'balanced',
  resolutionScale: 1.0,
  vsync: true,
  maxFPS: 0,
  
  bloom: { enabled: true, intensity: 0.6, threshold: 0.8, radius: 0.5 },
  ssao: { enabled: true, radius: 0.5, bias: 0.025, intensity: 0.7, samples: 16 },
  filmGrain: { enabled: true, intensity: 0.3 },
  vignette: { enabled: true, intensity: 0.4, smoothness: 0.5 },
  toneMapping: { enabled: true, exposure: 1.0, mode: 'aces' },
  fxaa: { enabled: true },
  taa: { enabled: false, jitter: 0.5 },
  
  shadowQuality: 'high',
  shadowDistance: 100,
  shadowResolution: 2048,
  csmCascades: 4,
  csmFade: true,
  
  iblEnabled: true,
  iblIntensity: 1.0,
  lightProbesEnabled: true,
  probeResolution: 128,
  
  parallaxMapping: true,
  clearcoatEnabled: true,
  iridescenceEnabled: true,
  transmissionEnabled: true,
  
  volumetricFog: { enabled: true, density: 0.1, heightFalloff: 0.5 },
  godRays: { enabled: true, intensity: 0.5 },
  particles: { enabled: true, maxCount: 10000, quality: 'high' },
  
  depthOfField: { enabled: false, focalDistance: 10, focalLength: 50, fstop: 2.8 },
  motionBlur: { enabled: false, intensity: 0.5 },
  chromaticAberration: { enabled: false, intensity: 0.1 },
};

const defaultControlsLayout: ControlsLayout = {
  zones: [
    {
      id: 'move',
      type: 'joystick',
      position: { x: 0.15, y: 0.85 },
      size: { w: 0.25, h: 0.25 },
      anchor: 'bottom-left',
      opacity: 0.7,
      scale: 1.0,
      deadzone: 0.15,
      sensitivity: 1.0,
      haptics: true,
      action: 'move',
    },
    {
      id: 'look',
      type: 'touchpad',
      position: { x: 0.85, y: 0.5 },
      size: { w: 0.55, h: 1.0 },
      anchor: 'center',
      opacity: 0.0,
      scale: 1.0,
      sensitivity: 1.2,
      haptics: false,
      action: 'look',
    },
    {
      id: 'jump',
      type: 'button',
      position: { x: 0.85, y: 0.85 },
      size: { w: 0.12, h: 0.12 },
      anchor: 'bottom-right',
      opacity: 0.8,
      scale: 1.0,
      haptics: true,
      action: 'jump',
    },
    {
      id: 'sprint',
      type: 'button',
      position: { x: 0.7, y: 0.85 },
      size: { w: 0.12, h: 0.12 },
      anchor: 'bottom-right',
      opacity: 0.6,
      scale: 1.0,
      haptics: true,
      action: 'sprint',
    },
  ],
  globalScale: 1.0,
  globalOpacity: 1.0,
  hapticsEnabled: true,
};

const defaultControlsSettings: ControlsSettings = {
  scheme: 'classic',
  customLayout: defaultControlsLayout,
  
  lookSensitivity: 1.2,
  moveSensitivity: 1.0,
  invertY: false,
  invertX: false,
  
  gyroEnabled: false,
  gyroSensitivity: 1.0,
  gyroInvertY: false,
  gyroInvertX: false,
  
  hapticsEnabled: true,
  hapticsIntensity: 0.6,
  hapticsOnJump: true,
  hapticsOnSprint: true,
  hapticsOnCollision: true,
  
  autoSprint: true,
  sprintThreshold: 0.7,
  tapToJump: true,
  holdToSprint: false,
  doubleTapToSprint: false,
  
  largeTouchTargets: false,
  highContrastControls: false,
  showControlHints: true,
  vibrationOnError: true,
};

const defaultAudioSettings: AudioSettings = {
  masterVolume: 1.0,
  sfxVolume: 0.8,
  musicVolume: 0.5,
  ambienceVolume: 0.7,
  voiceVolume: 1.0,
  spatialAudio: true,
  dopplerEffect: true,
  muteOnFocusLoss: true,
  duckingEnabled: true,
};

const defaultGameplaySettings: GameplaySettings = {
  showPlayerNames: true,
  playerNameDistance: 15,
  showRelicHints: true,
  showRelicProgress: true,
  autoInteract: false,
  parkourCheckpoints: true,
  fallDamage: true,
  showDamageNumbers: false,
  showXPGain: true,
  streamerMode: false,
  hideChat: false,
  hideEmotes: false,
};

const defaultAccessibilitySettings: AccessibilitySettings = {
  highContrast: false,
  largeText: false,
  reduceMotion: false,
  colorBlindMode: 'default',
  screenReaderHints: true,
  controlSize: 1.0,
  focusIndicator: true,
  textToSpeech: false,
  speechToText: false,
  subtitles: true,
  subtitleSize: 'medium',
  subtitleBackground: true,
};

const defaultInterfaceSettings: InterfaceSettings = {
  language: 'en',
  theme: 'system',
  hudScale: 1.0,
  hudOpacity: 0.9,
  showFPS: false,
  showPing: true,
  showServerInfo: true,
  compactMode: false,
  animationsEnabled: true,
  tooltipDelay: 200,
};

const defaultNetworkSettings: NetworkSettings = {
  region: 'auto',
  maxPing: 150,
  autoReconnect: true,
  reconnectAttempts: 5,
  reconnectDelay: 3000,
  predictiveMovement: true,
  interpolation: 100,
};

const defaultPrivacySettings: PrivacySettings = {
  showOnlineStatus: true,
  allowFriendRequests: true,
  allowPartyInvites: true,
  allowTradeRequests: true,
  showInLeaderboards: true,
  sharePlaytime: false,
  dataCollection: true,
  crashReporting: true,
};

export const defaultSettings: AllSettings = {
  graphics: defaultGraphicsSettings,
  controls: defaultControlsSettings,
  audio: defaultAudioSettings,
  gameplay: defaultGameplaySettings,
  accessibility: defaultAccessibilitySettings,
  interface: defaultInterfaceSettings,
  network: defaultNetworkSettings,
  privacy: defaultPrivacySettings,
};

// ============================================================================
// QUALITY PRESETS
// ============================================================================

export const qualityPresets: Record<GraphicsQuality, Partial<GraphicsSettings>> = {
  performance: {
    qualityPreset: 'performance',
    resolutionScale: 0.75,
    maxFPS: 60,
    bloom: { enabled: false, intensity: 0, threshold: 0, radius: 0 },
    ssao: { enabled: false, radius: 0, bias: 0, intensity: 0, samples: 0 },
    filmGrain: { enabled: false, intensity: 0 },
    vignette: { enabled: false, intensity: 0, smoothness: 0 },
    fxaa: { enabled: true },
    taa: { enabled: false, jitter: 0 },
    shadowQuality: 'low',
    shadowDistance: 30,
    shadowResolution: 512,
    csmCascades: 2,
    iblEnabled: false,
    lightProbesEnabled: false,
    parallaxMapping: false,
    clearcoatEnabled: false,
    iridescenceEnabled: false,
    transmissionEnabled: false,
    volumetricFog: { enabled: false, density: 0, heightFalloff: 0 },
    godRays: { enabled: false, intensity: 0 },
    particles: { enabled: true, maxCount: 1000, quality: 'low' },
    depthOfField: { enabled: false, focalDistance: 0, focalLength: 0, fstop: 0 },
    motionBlur: { enabled: false, intensity: 0 },
    chromaticAberration: { enabled: false, intensity: 0 },
  },
  balanced: {
    qualityPreset: 'balanced',
    resolutionScale: 1.0,
    maxFPS: 60,
    bloom: { enabled: true, intensity: 0.5, threshold: 0.8, radius: 0.4 },
    ssao: { enabled: true, radius: 0.4, bias: 0.025, intensity: 0.6, samples: 8 },
    filmGrain: { enabled: true, intensity: 0.25 },
    vignette: { enabled: true, intensity: 0.3, smoothness: 0.5 },
    fxaa: { enabled: true },
    taa: { enabled: false, jitter: 0 },
    shadowQuality: 'medium',
    shadowDistance: 60,
    shadowResolution: 1024,
    csmCascades: 3,
    iblEnabled: true,
    iblIntensity: 0.8,
    lightProbesEnabled: true,
    probeResolution: 64,
    parallaxMapping: true,
    clearcoatEnabled: true,
    iridescenceEnabled: false,
    transmissionEnabled: true,
    volumetricFog: { enabled: true, density: 0.08, heightFalloff: 0.5 },
    godRays: { enabled: true, intensity: 0.4 },
    particles: { enabled: true, maxCount: 5000, quality: 'medium' },
    depthOfField: { enabled: false, focalDistance: 0, focalLength: 0, fstop: 0 },
    motionBlur: { enabled: false, intensity: 0 },
    chromaticAberration: { enabled: false, intensity: 0 },
  },
  quality: {
    qualityPreset: 'quality',
    resolutionScale: 1.0,
    maxFPS: 60,
    bloom: { enabled: true, intensity: 0.7, threshold: 0.75, radius: 0.6 },
    ssao: { enabled: true, radius: 0.5, bias: 0.02, intensity: 0.8, samples: 16 },
    filmGrain: { enabled: true, intensity: 0.35 },
    vignette: { enabled: true, intensity: 0.45, smoothness: 0.6 },
    fxaa: { enabled: false },
    taa: { enabled: true, jitter: 0.5 },
    shadowQuality: 'high',
    shadowDistance: 100,
    shadowResolution: 2048,
    csmCascades: 4,
    iblEnabled: true,
    iblIntensity: 1.0,
    lightProbesEnabled: true,
    probeResolution: 128,
    parallaxMapping: true,
    clearcoatEnabled: true,
    iridescenceEnabled: true,
    transmissionEnabled: true,
    volumetricFog: { enabled: true, density: 0.12, heightFalloff: 0.4 },
    godRays: { enabled: true, intensity: 0.6 },
    particles: { enabled: true, maxCount: 15000, quality: 'high' },
    depthOfField: { enabled: true, focalDistance: 10, focalLength: 50, fstop: 2.8 },
    motionBlur: { enabled: true, intensity: 0.3 },
    chromaticAberration: { enabled: false, intensity: 0.05 },
  },
  ultra: {
    qualityPreset: 'ultra',
    resolutionScale: 1.25,
    maxFPS: 144,
    bloom: { enabled: true, intensity: 0.9, threshold: 0.7, radius: 0.8 },
    ssao: { enabled: true, radius: 0.6, bias: 0.015, intensity: 1.0, samples: 32 },
    filmGrain: { enabled: true, intensity: 0.4 },
    vignette: { enabled: true, intensity: 0.5, smoothness: 0.7 },
    fxaa: { enabled: false },
    taa: { enabled: true, jitter: 0.75 },
    shadowQuality: 'ultra',
    shadowDistance: 150,
    shadowResolution: 4096,
    csmCascades: 4,
    iblEnabled: true,
    iblIntensity: 1.2,
    lightProbesEnabled: true,
    probeResolution: 256,
    parallaxMapping: true,
    clearcoatEnabled: true,
    iridescenceEnabled: true,
    transmissionEnabled: true,
    volumetricFog: { enabled: true, density: 0.15, heightFalloff: 0.3 },
    godRays: { enabled: true, intensity: 0.8 },
    particles: { enabled: true, maxCount: 30000, quality: 'high' },
    depthOfField: { enabled: true, focalDistance: 10, focalLength: 50, fstop: 2.0 },
    motionBlur: { enabled: true, intensity: 0.5 },
    chromaticAberration: { enabled: true, intensity: 0.1 },
  },
};

// ============================================================================
// SETTINGS STORE (Zustand)
// ============================================================================

interface SettingsStore extends AllSettings {
  // Actions
  updateGraphics: (settings: Partial<GraphicsSettings>) => void;
  updateControls: (settings: Partial<ControlsSettings>) => void;
  updateAudio: (settings: Partial<AudioSettings>) => void;
  updateGameplay: (settings: Partial<GameplaySettings>) => void;
  updateAccessibility: (settings: Partial<AccessibilitySettings>) => void;
  updateInterface: (settings: Partial<InterfaceSettings>) => void;
  updateNetwork: (settings: Partial<NetworkSettings>) => void;
  updatePrivacy: (settings: Partial<PrivacySettings>) => void;
  
  // Quality preset
  applyQualityPreset: (preset: GraphicsQuality) => void;
  
  // Controls layout
  updateControlsLayout: (layout: ControlsLayout) => void;
  resetControlsLayout: () => void;
  
  // Migration
  migrate: (oldSettings: any) => void;
  
  // Reset
  resetAll: () => void;
  resetCategory: <K extends keyof AllSettings>(category: K) => void;
}

const STORAGE_VERSION = 2;
const STORAGE_KEY = 'lobby_atrium_settings_v2';

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...defaultSettings,
      
      updateGraphics: (settings) => set(state => ({
        graphics: { ...state.graphics, ...settings },
      })),
      
      updateControls: (settings) => set(state => ({
        controls: { ...state.controls, ...settings },
      })),
      
      updateAudio: (settings) => set(state => ({
        audio: { ...state.audio, ...settings },
      })),
      
      updateGameplay: (settings) => set(state => ({
        gameplay: { ...state.gameplay, ...settings },
      })),
      
      updateAccessibility: (settings) => set(state => ({
        accessibility: { ...state.accessibility, ...settings },
      })),
      
      updateInterface: (settings) => set(state => ({
        interface: { ...state.interface, ...settings },
      })),
      
      updateNetwork: (settings) => set(state => ({
        network: { ...state.network, ...settings },
      })),
      
      updatePrivacy: (settings) => set(state => ({
        privacy: { ...state.privacy, ...settings },
      })),
      
      applyQualityPreset: (preset) => {
        const presetSettings = qualityPresets[preset];
        set(state => ({
          graphics: { ...state.graphics, ...presetSettings, qualityPreset: preset },
        }));
      },
      
      updateControlsLayout: (layout) => set(state => ({
        controls: { ...state.controls, customLayout: layout, scheme: 'custom' },
      })),
      
      resetControlsLayout: () => set(state => ({
        controls: { ...state.controls, customLayout: defaultControlsLayout, scheme: 'classic' },
      })),
      
      migrate: (oldSettings) => {
        // Migration from v1
        if (oldSettings?.version === 1) {
          // Map old settings to new structure
          const migrated: Partial<AllSettings> = {
            graphics: {
              ...defaultGraphicsSettings,
              qualityPreset: oldSettings.graphicsQuality || 'balanced',
              resolutionScale: oldSettings.resolutionScale || 1.0,
            },
            controls: {
              ...defaultControlsSettings,
              lookSensitivity: oldSettings.lookSensitivity || 1.2,
              moveSensitivity: oldSettings.moveSensitivity || 1.0,
              invertY: oldSettings.invertY || false,
            },
            audio: {
              ...defaultAudioSettings,
              masterVolume: oldSettings.masterVolume || 1.0,
              sfxVolume: oldSettings.sfxVolume || 0.8,
              musicVolume: oldSettings.musicVolume || 0.5,
            },
          };
          set(state => ({ ...state, ...migrated }));
        }
      },
      
      resetAll: () => set(defaultSettings),
      
      resetCategory: (category) => set(state => ({
        ...state,
        [category]: defaultSettings[category],
      })),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: any, version: number) => {
        if (version < 2) {
          // Migrate from v1
          const store = useSettingsStore.getState();
          store.migrate(persistedState);
        }
        return persistedState as SettingsStore;
      },
      onRehydrateStorage: () => (state: SettingsStore | undefined) => {
        if (state) {
          // Ensure all nested objects exist
          for (const key of Object.keys(defaultSettings) as (keyof AllSettings)[]) {
            const k = key;
            if (!state[k]) {
              (state as any)[k] = defaultSettings[k];
            } else {
              // Merge with defaults to ensure new settings exist
              (state as any)[k] = { ...defaultSettings[k], ...(state as any)[k] };
            }
          }
        }
      },
    }
  )
);

// ============================================================================
// SETTINGS HOOKS
// ============================================================================

import { useCallback } from 'react';

export function useGraphicsSettings() {
  const { graphics, updateGraphics, applyQualityPreset } = useSettingsStore();
  return { graphics, updateGraphics, applyQualityPreset, qualityPresets };
}

export function useControlsSettings() {
  const { controls, updateControls, updateControlsLayout, resetControlsLayout } = useSettingsStore();
  return { controls, updateControls, updateControlsLayout, resetControlsLayout, defaultControlsLayout };
}

export function useAudioSettings() {
  const { audio, updateAudio } = useSettingsStore();
  return { audio, updateAudio };
}

export function useGameplaySettings() {
  const { gameplay, updateGameplay } = useSettingsStore();
  return { gameplay, updateGameplay };
}

export function useAccessibilitySettings() {
  const { accessibility, updateAccessibility } = useSettingsStore();
  return { accessibility, updateAccessibility };
}

export function useInterfaceSettings() {
  const { interface: interfaceSettings, updateInterface } = useSettingsStore();
  return { interface: interfaceSettings, updateInterface };
}

export function useNetworkSettings() {
  const { network, updateNetwork } = useSettingsStore();
  return { network, updateNetwork };
}

export function usePrivacySettings() {
  const { privacy, updatePrivacy } = useSettingsStore();
  return { privacy, updatePrivacy };
}

export function useAllSettings() {
  return useSettingsStore();
}

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Deep merge two settings objects
 */
export function mergeSettings<T extends Record<string, any>>(base: T, override: Partial<T>): T {
  const result = { ...base } as T;
  for (const [key, value] of Object.entries(override)) {
    const k = key as keyof T;
    if (value && typeof value === 'object' && !Array.isArray(value) && base[k] && typeof base[k] === 'object') {
      result[k] = mergeSettings(base[k] as Record<string, any>, value as Record<string, any>) as T[keyof T];
    } else {
      result[k] = value as T[keyof T];
    }
  }
  return result;
}

/**
 * Export settings as JSON string
 */
export function exportSettings(): string {
  const state = useSettingsStore.getState();
  const { migrate, resetAll, resetCategory, applyQualityPreset, updateControlsLayout, resetControlsLayout, ...settings } = state;
  return JSON.stringify(settings, null, 2);
}

/**
 * Import settings from JSON string
 */
export function importSettings(json: string): boolean {
  try {
    const imported = JSON.parse(json);
    const state = useSettingsStore.getState();
    
    // Validate and merge each category
    for (const key of Object.keys(defaultSettings) as (keyof AllSettings)[]) {
      if (imported[key]) {
        const updateFnName = `update${key.charAt(0).toUpperCase() + key.slice(1)}` as keyof SettingsStore;
        const updateFn = state[updateFnName];
        if (typeof updateFn === 'function') {
          (updateFn as (settings: any) => void)(imported[key]);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Get quality preset for current hardware
 */
export function detectQualityPreset(): GraphicsQuality {
  if (typeof navigator === 'undefined') return 'balanced';
  
  // Check hardware concurrency
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as any).deviceMemory || 4;
  const isMobile = /Mobi|Android/i.test(navigator.userAgent);
  
  if (isMobile) {
    if (cores >= 8 && memory >= 6) return 'quality';
    if (cores >= 4 && memory >= 4) return 'balanced';
    return 'performance';
  }
  
  // Desktop
  if (cores >= 16 && memory >= 16) return 'ultra';
  if (cores >= 8 && memory >= 8) return 'quality';
  if (cores >= 4 && memory >= 4) return 'balanced';
  return 'performance';
}