
export type BehaviorTriggerType =
  | "on_tap"
  | "on_collision"
  | "on_animation_complete"
  | "on_scene_start"
  | "on_marker_found";

export type BehaviorActionType =
  | "play_animation"
  | "show_object"
  | "hide_object"
  | "play_audio"
  | "show_modal"
  | "set_variable"
  | "spawn_object"
  | "despawn_object"
  | "scroll_texture";

export type BehaviorLoopMode = "loop" | "once";

export type BehaviorVariableOperation =
  | "set"
  | "add"
  | "subtract";
// Pengaturan untuk setiap action.
export interface BehaviorAction {
  id: string;
  type: BehaviorActionType;

    // Pengaturan Animated Texture Scrolling.
  textureScrollAxis?: "x" | "y";
  textureScrollSpeed?: number;

  // Objek yang menjadi target action.
  targetObjectId?: string;


  // Menentukan apakah Hide Object menargetkan
// objek asli atau instance hasil Spawn.
//
// "scene_object" = objek asli di Scene Editor.
// "spawn_instance" = objek hasil Spawn.
//
// Jika kosong, gunakan "scene_object"
// agar behavior lama tetap kompatibel.
targetMode?: "scene_object" | "spawn_instance";

  // Offset posisi Spawn relatif terhadap posisi objek sumber.
// Satuan mengikuti unit Three.js.
spawnOffsetX?: number;
spawnOffsetY?: number;
spawnOffsetZ?: number;

// Rotasi tambahan untuk objek Spawn.
// Satuan derajat (degrees).
spawnRotationX?: number;
spawnRotationY?: number;
spawnRotationZ?: number;

// Pengali skala objek Spawn.
// Nilai 1 berarti ukuran mengikuti objek sumber.
spawnScaleX?: number;
spawnScaleY?: number;
spawnScaleZ?: number;

// Pengaturan animasi khusus Spawn Object.
// Tidak memengaruhi animasi objek sumber.
spawnAnimationName?: string;

// Rentang frame animasi Spawn.
spawnStartFrame?: number;
spawnEndFrame?: number;

// Mode pemutaran animasi Spawn.
spawnLoopMode?: BehaviorLoopMode;

  // Pengaturan animasi.
  animationName?: string;
  startFrame?: number;
  endFrame?: number;
  loopMode?: BehaviorLoopMode;

  // Asset audio atau konten lain.
  assetId?: string;

  // Pengaturan loop khusus Play Audio.
  audioLoopMode?: BehaviorLoopMode;

  // Cegah Play Once bertumpuk saat audio masih aktif.
  preventOverlap?: boolean;

  // Konten modal.
  title?: string;
  description?: string;

  // Gambar opsional untuk Show Modal.
  modalImageAssetId?: string;

  // Variabel.
variableName?: string;
variableOperation?: BehaviorVariableOperation;
variableValue?: number;

  // Menunggu action selesai sebelum melanjutkan.
  waitUntilComplete?: boolean;
}

// Satu behavior memiliki satu trigger
// dan dapat menjalankan beberapa action.
export interface SceneBehavior {
  id: string;
  scene_id: string;
  object_id: string;

  name: string;
  enabled: boolean;

  trigger_type: BehaviorTriggerType;

  // Untuk trigger collision atau kondisi tertentu.
  trigger_target_id: string | null;

  actions: BehaviorAction[];

  created_at: string;
  updated_at: string;
}
