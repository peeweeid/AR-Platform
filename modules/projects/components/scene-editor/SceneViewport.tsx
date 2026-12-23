"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { SceneObject } from "../../types/sceneObject";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { Button } from "@/components/ui/button";
import type { BehaviorAction } from "../../types/sceneBehavior";
import { getAssets, getAssetUrl } from "../../services/assetService";
import type { SceneBehavior } from "@/modules/projects/types/sceneBehavior";
interface SceneViewportProps {
   projectId: string;
  objects: SceneObject[];
  sceneBehaviors: SceneBehavior[];

    isPlayPreview?: boolean;

      onObjectTap?: (objectId: string) => void;

  selectedObjectId: string | null;

  objectModelUrls: Record<string, string>;

previewActionBatch?: {
  id: number;
  actions: BehaviorAction[];
} | null;

  onAnimationNamesChange?: (
    objectId: string,
    names: string[],
  ) => void;

  onAnimationMetadataChange?: (
  objectId: string,
  clips: { name: string; duration: number }[],
) => void;

  position?: {
    x: number;
    y: number;
    z: number;
  };

  rotation?: {
    x: number;
    y: number;
    z: number;
  };

  scale?: {
    x: number;
    y: number;
    z: number;
  };

  onPositionChange?: (position: {
    x: number;
    y: number;
    z: number;
  }) => void;

  onRotationChange?: (rotation: {
    x: number;
    y: number;
    z: number;
  }) => void;

  onScaleChange?: (scale: {
    x: number;
    y: number;
    z: number;
  }) => void;
}

export function SceneViewport({
  projectId,
  objects,
  sceneBehaviors,
  selectedObjectId,
    isPlayPreview = false,
      onObjectTap,
      previewActionBatch,
  objectModelUrls,
  onAnimationNamesChange,
  onAnimationMetadataChange,
  position,
  rotation,
  scale,
  onPositionChange,
  onRotationChange,
  onScaleChange,
}: SceneViewportProps) {
  const containerRef =
    useRef<HTMLDivElement | null>(null);
  
  const transformControlsRef =
  useRef<TransformControls | null>(null);

  const isPlayPreviewRef = useRef(isPlayPreview);

const onObjectTapRef = useRef(onObjectTap);

useEffect(() => {
  isPlayPreviewRef.current = isPlayPreview;
}, [isPlayPreview]);

useEffect(() => {
  onObjectTapRef.current = onObjectTap;
}, [onObjectTap]);

  const modelRefs = useRef<
  Record<string, THREE.Object3D>
>({});

// Menandai apakah seluruh model GLB sudah selesai dimuat.
const [isSceneModelsReady, setIsSceneModelsReady] =
  useState(false);

// Mencegah On Scene Start dijalankan lebih dari satu kali
// dalam satu sesi Play Preview.
const sceneStartTriggeredRef = useRef(false);

const animationMixers = useRef<
  Record<string, THREE.AnimationMixer>
>({});

// AnimationMixer khusus instance Spawn saat Play Preview.
// Setiap clone memiliki mixer independen dari objek sumber.
const previewSpawnMixersRef = useRef<
  Map<THREE.Object3D, THREE.AnimationMixer>
>(new Map());

// Simpan pengaturan playback untuk setiap instance Spawn.
// Setiap Spawn memiliki AnimationAction dan rentang waktunya sendiri.
const previewSpawnPlaybackRef = useRef<
  Map<
    THREE.Object3D,
    {
      action: THREE.AnimationAction;
      startTime: number;
      endTime: number;
      loopMode: "loop" | "once";
    }
  >
>(new Map());

// AnimationClip asli dari setiap GLB.
// Digunakan untuk membuat animasi independen pada instance Spawn.
const animationClipsRef = useRef<
  Record<string, THREE.AnimationClip[]>
>({});

const animationPlaybackRef = useRef<
  Record<
    string,
    {
      action: THREE.AnimationAction;
      startTime: number;
      endTime: number;
      loopMode: "loop" | "once";
    }
  >
>({});

// Setiap texture menyimpan axis dan kecepatan scrolling.
// Registry Animated Texture Scrolling selama Play Preview.
const previewTextureScrollRef = useRef<
  Map<
    THREE.Texture,
    {
      axis: "x" | "y";
      speed: number;
      originalOffsetX: number;
      originalOffsetY: number;
      originalWrapS: THREE.Wrapping;
      originalWrapT: THREE.Wrapping;
    }
  >
>(new Map());

const previewAnimatedObjectIdsRef =
  useRef<Set<string>>(new Set());

const animationCompletionRef = useRef<
  Record<
    string,
    {
      resolve: (completed: boolean) => void;
    }
  >
>({});

const spawnAnimationCompletionRef = useRef<
  Map<
    THREE.Object3D,
    {
      resolve: (completed: boolean) => void;
    }
  >
>(new Map());

const [transformMode, setTransformMode] =
  useState<"translate" | "rotate" | "scale">("translate");

  
const [animationNames, setAnimationNames] =
  useState<Record<string, string[]>>({});

  const onAnimationNamesChangeRef = useRef(
  onAnimationNamesChange,
);

useEffect(() => {
  onAnimationNamesChangeRef.current =
    onAnimationNamesChange;
}, [onAnimationNamesChange]);

const onAnimationMetadataChangeRef = useRef(
  onAnimationMetadataChange,
);

useEffect(() => {
  onAnimationMetadataChangeRef.current =
    onAnimationMetadataChange;
}, [onAnimationMetadataChange]);
  
const [animationClips, setAnimationClips] =
  useState<Record<string, THREE.AnimationClip[]>>({});

  const lastPreviewCommandIdRef = useRef<number | null>(
  null,
);

const previewExecutionVersionRef = useRef(0);

const previewAudioRefs = useRef<Set<HTMLAudioElement>>(
  new Set(),
);

const previewLoopAudioRefs = useRef<
  Map<string, HTMLAudioElement>
>(new Map());

// Audio Play Once yang menggunakan Prevent Overlap.
const previewOnceAudioRefs = useRef<
  Map<string, HTMLAudioElement>
>(new Map());

// Mencegah tap berulang ketika audio masih loading.
const previewOnceAudioLoadingRefs = useRef<
  Map<string, number>
>(new Map());

// Menyimpan Promise penyelesaian Play Once.
// Digunakan ketika Prevent Overlap + Wait Until Complete aktif.
const previewOnceAudioCompletionRefs = useRef<
  Map<string, Promise<boolean>>
>(new Map());

// Menyimpan fungsi pembatalan Promise Play Once.
const previewOnceAudioCancelRefs = useRef<
  Map<string, () => void>
>(new Map());

const previewLoopAudioLoadingRefs = useRef<
  Map<string, number>
>(new Map());

const previewAudioWaitCancelRefs = useRef<
  Map<HTMLAudioElement, () => void>
>(new Map());

const [selectedAnimation, setSelectedAnimation] =
  useState<Record<string, string>>({});

  // Show Modal — data modal yang sedang ditampilkan.
const [previewModal, setPreviewModal] = useState<{
  title: string;
  description: string;
  imageUrl: string | null;
} | null>(null);

// Penyimpanan variabel sementara selama Play Preview.
// Contoh: { trashCount: 3, score: 100 }
const previewVariablesRef = useRef<Record<string, number>>({});

// Menyimpan seluruh objek hasil Spawn selama Play Preview.
// Objek ini tidak masuk ke Hierarchy permanen.
const previewSpawnedObjectsRef = useRef<THREE.Object3D[]>([]);

// Registry Spawn berdasarkan ID unik instance.
// Memudahkan pencarian Spawn untuk Hide / Despawn.
const previewSpawnInstancesRef = useRef<
  Map<string, THREE.Object3D>
>(new Map());

// Menyimpan pasangan objek yang sedang bertabrakan.
// Pasangan yang masih tercatat tidak akan memicu ulang behavior.
const collisionPairsRef = useRef<Set<string>>(new Set());

const collisionSourcesRef = useRef<Set<string>>(new Set());

const sceneBehaviorsRef = useRef(sceneBehaviors);

useEffect(() => {
  sceneBehaviorsRef.current = sceneBehaviors;
}, [sceneBehaviors]);

// Mengambil identitas runtime dari objek Three.js.
// Objek asli menggunakan Scene Object ID.
// Spawn Instance menggunakan ID unik masing-masing instance.
function getCollisionRuntimeId(
  object: THREE.Object3D,
): string | null {
  const spawnInstanceId =
    object.userData.spawnInstanceId as
      | string
      | undefined;

  if (spawnInstanceId) {
    return `spawn:${spawnInstanceId}`;
  }

  const sceneObjectId =
    object.userData.sceneObjectId as
      | string
      | undefined;

  if (sceneObjectId) {
    return `scene:${sceneObjectId}`;
  }

  return null;
}

// Mengambil ID objek sumber untuk mencocokkan Behavior.
// Spawn Instance menggunakan ID sumbernya.
function getCollisionSourceObjectId(
  object: THREE.Object3D,
): string | null {
  const spawnSourceObjectId =
    object.userData.spawnSourceObjectId as
      | string
      | undefined;

  if (spawnSourceObjectId) {
    return spawnSourceObjectId;
  }

  const sceneObjectId =
    object.userData.sceneObjectId as
      | string
      | undefined;

  return sceneObjectId ?? null;
}

function isCollisionObjectVisible(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;

  while (current) {
    if (!current.visible) {
      return false;
    }

    current = current.parent;
  }

  return true;
}

function detectPreviewCollisions(executionVersion: number) {
  if (!isPlayPreviewRef.current) return;

  const behaviors = sceneBehaviorsRef.current.filter(
    (behavior) =>
      behavior.enabled &&
      behavior.trigger_type === "on_collision" &&
      behavior.trigger_target_id,
  );

  const candidates = [
    ...Object.values(modelRefs.current),
    ...previewSpawnInstancesRef.current.values(),
  ];

  const activeCollisionPairs = new Set<string>();
  const activeCollisionSources = new Set<string>();
  const boundsCache = new Map<THREE.Object3D, THREE.Box3>();

  function getBounds(object: THREE.Object3D): THREE.Box3 {
    const cached = boundsCache.get(object);
    if (cached) return cached;

    object.updateWorldMatrix(true, true);

    const bounds = new THREE.Box3().setFromObject(object);
    boundsCache.set(object, bounds);

    return bounds;
  }

  for (const behavior of behaviors) {
    const sourceObjects = candidates.filter(
      (object) =>
        getCollisionSourceObjectId(object) === behavior.object_id,
    );

    const targetObjects = candidates.filter(
      (object) =>
        getCollisionSourceObjectId(object) === behavior.trigger_target_id,
    );

    for (const source of sourceObjects) {
      for (const target of targetObjects) {
        if (source === target) continue;

        if (
          !isCollisionObjectVisible(source) ||
          !isCollisionObjectVisible(target)
        ) {
          continue;
        }

        const sourceRuntimeId = getCollisionRuntimeId(source);
        const targetRuntimeId = getCollisionRuntimeId(target);

        if (!sourceRuntimeId || !targetRuntimeId) continue;

        const pairKey =
          `${behavior.id}|${sourceRuntimeId}|${targetRuntimeId}`;

        const sourceBounds = getBounds(source);
        const targetBounds = getBounds(target);

        if (sourceBounds.isEmpty() || targetBounds.isEmpty()) {
          continue;
        }

        if (!sourceBounds.intersectsBox(targetBounds)) {
          continue;
        }

 activeCollisionPairs.add(pairKey);

 const sourceLockKey = `${behavior.id}|${sourceRuntimeId}`;
activeCollisionSources.add(sourceLockKey);

if (!collisionSourcesRef.current.has(sourceLockKey)) {
  // Catat langsung sebelum menjalankan action.
  // Mencegah action Spawn dipanggil berulang
  // ketika animation loop masuk ke frame berikutnya.
  collisionPairsRef.current.add(pairKey);

  void executePreviewActions(
    behavior.actions,
    executionVersion,
  );
}
      }
    }
  }
  console.log(
  "COLLISION PAIRS:",
  [...activeCollisionPairs],
);

console.log(
  "PREVIOUS COLLISION PAIRS:",
  [...collisionPairsRef.current],
);

  collisionPairsRef.current = activeCollisionPairs;

  collisionSourcesRef.current = activeCollisionSources;
}

const [isAnimationPlaying, setIsAnimationPlaying] =
  useState<Record<string, boolean>>({});

  
const [animationLoopMode, setAnimationLoopMode] =
  useState<Record<string, "loop" | "once">>({});

  
const TIMELINE_FPS = 24;

const [animationStartFrames, setAnimationStartFrames] =
  useState<Record<string, number>>({});

const [animationEndFrames, setAnimationEndFrames] =
  useState<Record<string, number>>({});


 

function playSelectedAnimation() {
  if (!selectedObjectId) return;

  const objectId = selectedObjectId;
  const mixer = animationMixers.current[objectId];
  const clipName = selectedAnimation[objectId];

  if (!mixer || !clipName) return;

  const clips = animationClips[objectId] ?? [];

  const clip = clips.find(
    (animation) => animation.name === clipName,
  );

  if (!clip) return;

  // Ambil rentang frame tanpa memotong klip asli.
  const startFrame = Math.max(
    0,
    Math.floor(animationStartFrames[objectId] ?? 0),
  );

  const endFrame = Math.max(
    1,
    Math.floor(
      animationEndFrames[objectId] ??
        Math.ceil(clip.duration * TIMELINE_FPS),
    ),
  );

  const startTime = startFrame / TIMELINE_FPS;

  const endTime = Math.min(
    endFrame / TIMELINE_FPS,
    clip.duration,
  );

  // Pastikan rentang waktu valid.
  if (
    startTime >= clip.duration ||
    endTime <= startTime
  ) {
    return;
  }

  // Hentikan pemutaran sebelumnya pada objek ini saja.
  delete animationPlaybackRef.current[objectId];
  mixer.stopAllAction();

  // Gunakan klip asli, bukan AnimationUtils.subclip().
  const action = mixer.clipAction(clip);

  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();

  // Mulai tepat pada Start Frame yang dipilih.
  action.time = startTime;

  animationPlaybackRef.current[objectId] = {
    action,
    startTime,
    endTime,
    loopMode:
      animationLoopMode[objectId] ?? "loop",
  };

  // Terapkan pose pada frame awal tanpa menunggu frame berikutnya.
  mixer.update(0);

  setIsAnimationPlaying((previous) => ({
    ...previous,
    [objectId]: true,
  }));
}

function resolveAnimationCompletion(
  objectId: string,
  completed: boolean,
) {
  const completion =
    animationCompletionRef.current[objectId];

  if (!completion) return;

  delete animationCompletionRef.current[objectId];

  completion.resolve(completed);
}

function resolveSpawnAnimationCompletion(
  spawnedWrapper: THREE.Object3D,
  completed: boolean,
) {
  const completion =
    spawnAnimationCompletionRef.current.get(
      spawnedWrapper,
    );

  if (!completion) return;

  spawnAnimationCompletionRef.current.delete(
    spawnedWrapper,
  );

  completion.resolve(completed);
}

function setBehaviorObjectVisibility(
  action: BehaviorAction,
  visible: boolean,
): boolean {
  const objectId = action.targetObjectId;

  if (!objectId) {
    console.warn(
      "PLAY PREVIEW — VISIBILITY TARGET MISSING",
    );
    return false;
  }

  // Hide Spawn Instance: sembunyikan semua instance
  // yang berasal dari objek sumber yang dipilih.
if (
  (action.type === "hide_object" ||
    action.type === "show_object") &&
  action.targetMode === "spawn_instance"
) {
    const spawnedInstances =
      previewSpawnInstancesRef.current;

    let matchedCount = 0;

    for (const [spawnInstanceId, spawnedWrapper] of
      spawnedInstances.entries()) {
      if (
        spawnedWrapper.userData.spawnSourceObjectId !==
        objectId
      ) {
        continue;
      }

      spawnedWrapper.visible = visible;
      matchedCount += 1;

      console.log(
        "PLAY PREVIEW — SPAWN INSTANCE VISIBILITY:",
        spawnInstanceId,
        visible ? "SHOW" : "HIDE",
      );
    }

    console.log(
      "PLAY PREVIEW — SPAWN INSTANCE VISIBILITY RESULT:",
      objectId,
      visible ? "SHOW" : "HIDE",
      "MATCHED:",
      matchedCount,
    );

    return matchedCount > 0;
  }

  // Perilaku lama: Show/Hide objek asli di Scene Editor.
  const wrapper = modelRefs.current[objectId];

  if (!wrapper) {
    console.warn(
      "PLAY PREVIEW — VISIBILITY OBJECT NOT FOUND:",
      objectId,
    );
    return false;
  }

  // Hanya mengubah objek Three.js.
  // Tidak mengubah data permanen Scene Editor.
  wrapper.visible = visible;

  console.log(
    "PLAY PREVIEW — OBJECT VISIBILITY:",
    objectId,
    visible ? "SHOW" : "HIDE",
  );

  return true;
}

// Menghapus Spawn Instance berdasarkan objek sumber.
// Object asli di Hierarchy tidak ikut terhapus.
function despawnBehaviorObject(
  action: BehaviorAction,
): boolean {
  const sourceObjectId = action.targetObjectId;

  if (!sourceObjectId) {
    console.warn(
      "PLAY PREVIEW — DESPAWN TARGET MISSING",
    );
    return false;
  }

  let despawnedCount = 0;

  for (const [spawnInstanceId, spawnedWrapper] of
    previewSpawnInstancesRef.current.entries()) {

    if (
      spawnedWrapper.userData.spawnSourceObjectId !==
      sourceObjectId
    ) {
      continue;
    }

// Batalkan Wait Until Complete jika instance sedang ditunggu.
resolveSpawnAnimationCompletion(
  spawnedWrapper,
  false,
);

    // Hentikan dan bersihkan AnimationMixer instance.
    const spawnMixer =
      previewSpawnMixersRef.current.get(spawnedWrapper);

    if (spawnMixer) {
      spawnMixer.stopAllAction();
      spawnMixer.uncacheRoot(spawnMixer.getRoot());

      previewSpawnMixersRef.current.delete(
        spawnedWrapper,
      );
    }

    // Hapus playback animation instance.
    previewSpawnPlaybackRef.current.delete(
      spawnedWrapper,
    );

    // Hapus instance dari Three.js Scene.
    spawnedWrapper.removeFromParent();

    // Hapus dari registry Spawn.
    previewSpawnInstancesRef.current.delete(
      spawnInstanceId,
    );

    despawnedCount += 1;

    console.log(
      "PLAY PREVIEW — SPAWN INSTANCE DESPAWNED:",
      spawnInstanceId,
    );
  }

  // Hapus instance yang sudah di-despawn dari daftar cleanup.
  previewSpawnedObjectsRef.current =
    previewSpawnedObjectsRef.current.filter(
      (spawnedWrapper) =>
        spawnedWrapper.userData.spawnSourceObjectId !==
        sourceObjectId,
    );

  console.log(
    "PLAY PREVIEW — DESPAWN RESULT:",
    sourceObjectId,
    "REMOVED:",
    despawnedCount,
  );

  return despawnedCount > 0;
}

function playBehaviorAnimation(
  action: BehaviorAction,
): boolean {
  const objectId = action.targetObjectId;

  if (!objectId) return false;

  const mixer = animationMixers.current[objectId];
  const clips = animationClips[objectId] ?? [];

  if (!mixer) return false;

  const clip = clips.find(
    (item) => item.name === action.animationName,
  );

  if (!clip) {
    console.warn(
      "PLAY PREVIEW — ANIMATION CLIP NOT FOUND:",
      action.animationName,
    );
    return false;
  }

  const startFrame = Math.max(
    0,
    Math.floor(action.startFrame ?? 0),
  );

  const endFrame = Math.max(
    startFrame + 1,
    Math.floor(
      action.endFrame ??
        Math.ceil(clip.duration * TIMELINE_FPS),
    ),
  );

  const startTime = startFrame / TIMELINE_FPS;

  const endTime = Math.min(
    endFrame / TIMELINE_FPS,
    clip.duration,
  );

  if (
    startTime >= clip.duration ||
    endTime <= startTime
  ) {
    console.warn(
      "PLAY PREVIEW — INVALID ANIMATION RANGE:",
      action,
    );
    return false;
  }

// Batalkan penantian animasi sebelumnya pada target ini.
resolveAnimationCompletion(objectId, false);

// Hentikan animasi sebelumnya hanya pada target ini.
delete animationPlaybackRef.current[objectId];
mixer.stopAllAction();

  // Gunakan klip asli agar animasi skeletal tetap benar.
  const animationAction = mixer.clipAction(clip);

  animationAction.reset();
  animationAction.setLoop(THREE.LoopOnce, 1);
  animationAction.clampWhenFinished = true;
  animationAction.play();

  animationAction.time = startTime;

  animationPlaybackRef.current[objectId] = {
    action: animationAction,
    startTime,
    endTime,
    loopMode: action.loopMode ?? "once",
  };
  previewAnimatedObjectIdsRef.current.add(objectId);

  mixer.update(0);

  setIsAnimationPlaying((previous) => ({
    ...previous,
    [objectId]: true,
  }));

  console.log(
    "PLAY PREVIEW — ANIMATION STARTED:",
    objectId,
    clip.name,
    startFrame,
    endFrame,
  );
  return true;
}
function waitForPreviewAudio(
  audio: HTMLAudioElement,
  executionVersion: number,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;

    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;

      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("abort", handleAbort);

      previewAudioWaitCancelRefs.current.delete(audio);

      resolve(completed);
    };

    const handleEnded = () => {
      finish(
        previewExecutionVersionRef.current === executionVersion,
      );
    };

    const handleError = () => finish(false);
    const handleAbort = () => finish(false);

    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    audio.addEventListener("abort", handleAbort);

    // Stop Preview dapat memanggil fungsi ini.
    previewAudioWaitCancelRefs.current.set(
      audio,
      () => finish(false),
    );

    if (previewExecutionVersionRef.current !== executionVersion) {
      finish(false);
    }
  });
}

// Menunggu audio Play Once yang sedang aktif sampai selesai.
// Digunakan oleh Prevent Overlap + Wait Until Complete.


function createOnceAudioCompletion(
  actionId: string,
  executionVersion: number,
) {
  let resolveCompletion!: (completed: boolean) => void;
  let settled = false;

  const promise = new Promise<boolean>((resolve) => {
    resolveCompletion = resolve;
  });

  const finish = (completed: boolean) => {
    if (settled) return;

    settled = true;

    // Hapus hanya registry milik Promise ini.
    if (
      previewOnceAudioCompletionRefs.current.get(actionId) ===
      promise
    ) {
      previewOnceAudioCompletionRefs.current.delete(actionId);
      previewOnceAudioCancelRefs.current.delete(actionId);
    }

    resolveCompletion(
      completed &&
        previewExecutionVersionRef.current === executionVersion,
    );
  };

  previewOnceAudioCompletionRefs.current.set(actionId, promise);

  previewOnceAudioCancelRefs.current.set(
    actionId,
    () => finish(false),
  );

  return { promise, finish };
}

async function playBehaviorAudio(
  action: BehaviorAction,
  executionVersion: number,
): Promise<boolean> {
  if (!action.assetId) {
    console.warn("PLAY PREVIEW — AUDIO ASSET NOT SELECTED");
    return false;
  }
// Cegah audio Loop dari action yang sama berjalan ganda.
const isLoopAudio = action.audioLoopMode === "loop";

// Prevent Overlap hanya berlaku untuk Play Once.
const isPreventOverlapOnce =
  !isLoopAudio && action.preventOverlap === true;

if (isLoopAudio) {
  if (
    previewLoopAudioLoadingRefs.current.has(action.id) ||
    previewLoopAudioRefs.current.has(action.id)
  ) {
    console.log(
      "PLAY PREVIEW — AUDIO LOOP ALREADY ACTIVE:",
      action.id,
    );

    return true;
  }

  previewLoopAudioLoadingRefs.current.set(
    action.id,
    executionVersion,
  );
}

// Promise penyelesaian audio milik tap pertama.
let onceCompletion:
  | ReturnType<typeof createOnceAudioCompletion>
  | null = null;

let onceAudioRegistered = false;


// Cegah Play Once bertumpuk jika Prevent Overlap aktif.
if (isPreventOverlapOnce) {
  if (
    previewOnceAudioLoadingRefs.current.has(action.id) ||
    previewOnceAudioRefs.current.has(action.id)
  ) {
    console.log(
      "PLAY PREVIEW — ONCE AUDIO ALREADY ACTIVE:",
      action.id,
    );

   // Jika Wait OFF, langsung lanjut tanpa memutar audio baru.
if (!action.waitUntilComplete) {
  return true;
}

// Jika Wait ON, tunggu Promise milik audio pertama.
const activeCompletion =
  previewOnceAudioCompletionRefs.current.get(action.id);

if (!activeCompletion) {
  console.warn(
    "PLAY PREVIEW — ONCE AUDIO COMPLETION NOT FOUND:",
    action.id,
  );
  return false;
}

return await activeCompletion;
  }

  // Tandai audio sedang loading sebelum mengambil asset.
  previewOnceAudioLoadingRefs.current.set(
    action.id,
    executionVersion,
  );

  // Buat satu Promise bersama sebelum loading asset dimulai.
onceCompletion = createOnceAudioCompletion(
  action.id,
  executionVersion,
);

}

  try {
    const assets = await getAssets(projectId);

    if (previewExecutionVersionRef.current !== executionVersion) {
      return false;
    }

    const asset = assets.find(
      (item) =>
        item.id === action.assetId &&
        item.asset_type === "audio",
    );

    if (!asset?.file_path) {
      console.warn(
        "PLAY PREVIEW — AUDIO ASSET NOT FOUND:",
        action.assetId,
      );
      return false;
    }

    const url = await getAssetUrl(asset.file_path);

    if (previewExecutionVersionRef.current !== executionVersion) {
      return false;
    }

const audio = new Audio(url);

// Mengikuti pengaturan Audio Loop Mode dari Behavior Inspector.
const shouldLoop = action.audioLoopMode === "loop";

audio.loop = shouldLoop;
audio.volume = 1;

previewAudioRefs.current.add(audio);

// Daftarkan Play Once yang menggunakan Prevent Overlap.
if (isPreventOverlapOnce) {
  // Hapus status loading hanya jika milik eksekusi ini.
  if (
    previewOnceAudioLoadingRefs.current.get(action.id) ===
    executionVersion
  ) {
    previewOnceAudioLoadingRefs.current.delete(action.id);
  }

  // Daftarkan hanya jika Preview belum dibatalkan.
  if (previewExecutionVersionRef.current === executionVersion) {
    previewOnceAudioRefs.current.set(action.id, audio);
    onceAudioRegistered = true;
  }
}
// Daftarkan audio Loop agar tidak dibuat berulang.
if (shouldLoop) {
  // Hapus status loading hanya jika milik eksekusi ini.
  if (
    previewLoopAudioLoadingRefs.current.get(action.id) ===
    executionVersion
  ) {
    previewLoopAudioLoadingRefs.current.delete(action.id);
  }

  // Daftarkan hanya jika Preview masih aktif
  // dan eksekusi belum dibatalkan.
  if (previewExecutionVersionRef.current === executionVersion) {
    previewLoopAudioRefs.current.set(action.id, audio);
  }
}

const cleanup = () => {
  previewAudioRefs.current.delete(audio);

  // Selesaikan Promise bersama saat audio selesai atau error.
if (isPreventOverlapOnce) {
  onceCompletion?.finish(audio.ended);
}

  // Izinkan Play Once diputar ulang setelah audio selesai.
if (isPreventOverlapOnce) {
  if (previewOnceAudioRefs.current.get(action.id) === audio) {
    previewOnceAudioRefs.current.delete(action.id);
  }
}

  if (shouldLoop) {
    // Hapus hanya jika registry masih menunjuk audio ini.
    if (previewLoopAudioRefs.current.get(action.id) === audio) {
      previewLoopAudioRefs.current.delete(action.id);
    }
  }

  audio.removeEventListener("ended", cleanup);
  audio.removeEventListener("error", cleanup);
};

    audio.addEventListener("ended", cleanup);
    audio.addEventListener("error", cleanup);

    // Daftarkan listener sebelum audio mulai diputar.
  const completionPromise =
  action.waitUntilComplete && !shouldLoop
    ? waitForPreviewAudio(audio, executionVersion)
    : null;

    try {
      await audio.play();

      if (previewExecutionVersionRef.current !== executionVersion) {
        audio.pause();
        audio.currentTime = 0;
        cleanup();
        return false;
      }

      console.log(
        "PLAY PREVIEW — AUDIO STARTED:",
        asset.name,
      );

      // Tanpa Wait Until Complete, action berikutnya
      // tidak perlu menunggu audio selesai.
      if (!completionPromise) {
        return true;
      }

      console.log(
        "PLAY PREVIEW — WAITING FOR AUDIO:",
        asset.name,
      );

      const completed = await completionPromise;

      if (
        !completed ||
        previewExecutionVersionRef.current !== executionVersion
      ) {
        console.log(
          "PLAY PREVIEW — AUDIO WAIT CANCELLED:",
          asset.name,
        );
        return false;
      }

      console.log(
        "PLAY PREVIEW — AUDIO WAIT COMPLETED:",
        asset.name,
      );

      return true;
} catch (error) {
  // Batalkan Wait Until Complete milik audio ini.
  previewAudioWaitCancelRefs.current.get(audio)?.();

  // Selesaikan Promise Prevent Overlap dengan status gagal.
  // Ini juga membebaskan tap lain yang sedang menunggu.
  if (isPreventOverlapOnce) {
    onceCompletion?.finish(false);
  }

  // Hentikan audio yang gagal.
  audio.pause();

  // Bersihkan registry audio.
  cleanup();

  throw error;
}
  } catch (error) {
    console.error("PLAY PREVIEW — AUDIO FAILED:", error);
    return false;
} finally {
  // Jika loading gagal sebelum audio terdaftar,
  // selesaikan Promise agar tidak menggantung.
  if (isPreventOverlapOnce && !onceAudioRegistered) {
    onceCompletion?.finish(false);
  }

  // Bersihkan status loading Audio Loop.
  if (
    isLoopAudio &&
    previewLoopAudioLoadingRefs.current.get(action.id) ===
      executionVersion
  ) {
    previewLoopAudioLoadingRefs.current.delete(action.id);
  }

  // Bersihkan status loading Play Once.
  if (
    isPreventOverlapOnce &&
    previewOnceAudioLoadingRefs.current.get(action.id) ===
      executionVersion
  ) {
    previewOnceAudioLoadingRefs.current.delete(action.id);
  }
}
}

// Membuat instance baru dari objek sumber selama Play Preview.
function executeSpawnObject(
  action: BehaviorAction,
): THREE.Object3D | null {
  const sourceObjectId = action.targetObjectId;

  if (!sourceObjectId) {
    console.warn(
      "PLAY PREVIEW — SPAWN TARGET MISSING",
    );
  return null;
  }

  const sourceWrapper = modelRefs.current[sourceObjectId];

  if (!sourceWrapper) {
    console.warn(
      "PLAY PREVIEW — SPAWN SOURCE NOT LOADED:",
      sourceObjectId,
    );
    return null;
  }

// Clone objek sumber beserta skeleton/bone.
const spawnedWrapper = cloneSkeleton(sourceWrapper);

// Identitas unik untuk setiap instance Spawn.
const spawnInstanceId = crypto.randomUUID();

// Simpan identitas pada instance Spawn.
spawnedWrapper.userData.spawnInstanceId = spawnInstanceId;

// Simpan ID objek sumber untuk referensi Behavior.
spawnedWrapper.userData.spawnSourceObjectId = sourceObjectId;

// Pertahankan nama Spawn agar mudah dikenali.
spawnedWrapper.name = `${sourceWrapper.name}_Spawn`;
  // Jangan gunakan sceneObjectId sumber pada instance baru.
  // Supaya instance tidak dianggap sebagai objek asli CMS.
  delete spawnedWrapper.userData.sceneObjectId;

  // Pertahankan posisi, rotasi, dan skala dunia objek sumber.
  sourceWrapper.updateWorldMatrix(true, false);

  sourceWrapper.getWorldPosition(spawnedWrapper.position);
  sourceWrapper.getWorldQuaternion(spawnedWrapper.quaternion);
  sourceWrapper.getWorldScale(spawnedWrapper.scale);

// Offset Spawn berdasarkan konfigurasi Behavior.
// Menggunakan koordinat dunia (World Space).
spawnedWrapper.position.x += action.spawnOffsetX ?? 0;
spawnedWrapper.position.y += action.spawnOffsetY ?? 0;
spawnedWrapper.position.z += action.spawnOffsetZ ?? 0;

// Spawn Rotation tambahan.
// Nilai dari Behavior Inspector menggunakan derajat.
const spawnRotation = new THREE.Euler(
  THREE.MathUtils.degToRad(action.spawnRotationX ?? 0),
  THREE.MathUtils.degToRad(action.spawnRotationY ?? 0),
  THREE.MathUtils.degToRad(action.spawnRotationZ ?? 0),
  "XYZ",
);

// Terapkan rotasi tambahan terhadap orientasi objek sumber.
const rotationOffset = new THREE.Quaternion()
  .setFromEuler(spawnRotation);

spawnedWrapper.quaternion.multiply(rotationOffset);

// Spawn Scale sebagai pengali skala objek sumber.
spawnedWrapper.scale.multiply(
  new THREE.Vector3(
    action.spawnScaleX ?? 1,
    action.spawnScaleY ?? 1,
    action.spawnScaleZ ?? 1,
  ),
);

  // Spawn langsung di Three.js Scene, bukan Hierarchy CMS.
  // const scene = sourceWrapper.parent;

  // Kita perlu menemukan root Scene, bukan parent wrapper.
  let root: THREE.Object3D = sourceWrapper;

  while (root.parent) {
    root = root.parent;
  }

  if (!(root instanceof THREE.Scene)) {
    console.warn(
      "PLAY PREVIEW — SPAWN SCENE NOT FOUND",
    );
   return null;
  }

 // Tambahkan instance Spawn ke Three.js Scene.
root.add(spawnedWrapper);

// Ambil AnimationClip milik objek sumber.
const sourceClips =
  animationClipsRef.current[sourceObjectId] ?? [];

console.log(
  "PLAY PREVIEW — SPAWN SOURCE CLIPS:",
  sourceObjectId,
  sourceClips.length,
  sourceClips.map((clip) => clip.name),
);

// Pilih AnimationClip sesuai pengaturan Spawn.
// Jika belum dipilih, gunakan clip pertama sebagai fallback.
const spawnClip =
  sourceClips.find(
    (clip) => clip.name === action.spawnAnimationName,
  ) ??
  (!action.spawnAnimationName ? sourceClips[0] : undefined);

if (spawnClip) {
  // Child pertama merupakan clone dari gltf.scene.
  const spawnedModel = spawnedWrapper.children[0];

  if (spawnedModel) {
    // Satu AnimationMixer untuk satu instance Spawn.
    const spawnMixer = new THREE.AnimationMixer(
      spawnedModel,
    );

    previewSpawnMixersRef.current.set(
      spawnedWrapper,
      spawnMixer,
    );

const spawnAnimationAction =
  spawnMixer.clipAction(spawnClip);

// Ambil rentang frame dari pengaturan Spawn.
const startFrame = Math.max(
  0,
  Math.floor(action.spawnStartFrame ?? 0),
);

const endFrame = Math.max(
  1,
  Math.floor(
    action.spawnEndFrame ??
      Math.ceil(spawnClip.duration * TIMELINE_FPS),
  ),
);

// Konversi frame menjadi detik.
const startTime = startFrame / TIMELINE_FPS;

const endTime = Math.min(
  endFrame / TIMELINE_FPS,
  spawnClip.duration,
);

// Ambil Playback Mode.
const loopMode = action.spawnLoopMode ?? "loop";

// Pastikan rentang animasi valid.
if (
  startTime >= spawnClip.duration ||
  endTime <= startTime
) {
  console.warn(
    "PLAY PREVIEW — INVALID SPAWN FRAME RANGE:",
    spawnedWrapper.name,
    startFrame,
    endFrame,
  );
} else {
  spawnAnimationAction.reset();

  // Batas frame akan dikontrol manual oleh animate().
  spawnAnimationAction.setLoop(
    THREE.LoopOnce,
    1,
  );

  spawnAnimationAction.clampWhenFinished = true;
  spawnAnimationAction.play();

  // Mulai dari Start Frame.
  spawnAnimationAction.time = startTime;

  // Simpan playback khusus instance Spawn ini.
  previewSpawnPlaybackRef.current.set(
    spawnedWrapper,
    {
      action: spawnAnimationAction,
      startTime,
      endTime,
      loopMode,
    },
  );

  // Terapkan pose awal langsung.
  spawnMixer.update(0);

  console.log(
    "PLAY PREVIEW — SPAWN FRAME RANGE:",
    spawnedWrapper.name,
    {
      startFrame,
      endFrame,
      startTime,
      endTime,
      loopMode,
    },
  );
}

    console.log(
      "PLAY PREVIEW — SPAWN ANIMATION STARTED:",
      spawnedWrapper.name,
      spawnClip.name,
    );

    console.log(
      "PLAY PREVIEW — SPAWN MIXER CREATED:",
      spawnedWrapper.name,
      sourceClips.length,
    );
  }
} else {
  console.log(
    "PLAY PREVIEW — SPAWN ANIMATION NOT FOUND:",
    spawnedWrapper.name,
    action.spawnAnimationName ?? "",
  );
}
  // Daftarkan instance untuk cleanup saat Stop Preview.
  previewSpawnedObjectsRef.current.push(spawnedWrapper);

// Daftarkan Spawn berdasarkan ID unik.
previewSpawnInstancesRef.current.set(
  spawnInstanceId,
  spawnedWrapper,
);

console.log(
  "PLAY PREVIEW — SPAWN INSTANCE REGISTERED:",
  spawnInstanceId,
);

console.log(
  "PLAY PREVIEW — OBJECT SPAWNED:",
  {
    name: spawnedWrapper.name,
    spawnInstanceId:
      spawnedWrapper.userData.spawnInstanceId,
    sourceObjectId:
      spawnedWrapper.userData.spawnSourceObjectId,
  },
);

  return spawnedWrapper;
}

// Menjalankan Set Variable selama Play Preview.
function executeSetVariable(action: BehaviorAction): boolean {
  const variableName = action.variableName?.trim();

  if (!variableName) {
    console.warn(
      "PLAY PREVIEW — VARIABLE NAME MISSING",
    );
    return false;
  }

  const value = action.variableValue ?? 0;

  if (!Number.isFinite(value)) {
    console.warn(
      "PLAY PREVIEW — INVALID VARIABLE VALUE:",
      value,
    );
    return false;
  }

  // Variabel yang belum pernah dibuat dianggap bernilai 0.
  const currentValue =
    previewVariablesRef.current[variableName] ?? 0;

  const operation = action.variableOperation ?? "set";

  let nextValue: number;

  switch (operation) {
    case "set":
      nextValue = value;
      break;

    case "add":
      nextValue = currentValue + value;
      break;

    case "subtract":
      nextValue = currentValue - value;
      break;

    default:
      console.warn(
        "PLAY PREVIEW — UNKNOWN VARIABLE OPERATION:",
        operation,
      );
      return false;
  }

  // Simpan nilai terbaru hanya selama Play Preview.
  previewVariablesRef.current[variableName] = nextValue;

  console.log(
    "PLAY PREVIEW — VARIABLE UPDATED:",
    variableName,
    currentValue,
    "→",
    nextValue,
    `(${operation} ${value})`,
  );

  return true;
}

// Menyiapkan Show Modal untuk Play Preview.
async function showBehaviorModal(
  action: BehaviorAction,
  executionVersion: number,
): Promise<void> {
  const title = action.title ?? "";
  const description = action.description ?? "";

  let imageUrl: string | null = null;

  // Ambil gambar jika Modal Image dipilih.
  if (action.modalImageAssetId) {
    try {
      const assets = await getAssets(projectId);

      // Jangan lanjut jika Preview sudah dihentikan.
      if (
        previewExecutionVersionRef.current !== executionVersion
      ) {
        return;
      }

      const imageAsset = assets.find(
        (asset) =>
          asset.id === action.modalImageAssetId &&
          asset.asset_type === "image",
      );

      if (imageAsset?.file_path) {
        imageUrl = await getAssetUrl(imageAsset.file_path);
      } else {
        console.warn(
          "PLAY PREVIEW — MODAL IMAGE NOT FOUND:",
          action.modalImageAssetId,
        );
      }
    } catch (error) {
      console.error(
        "PLAY PREVIEW — MODAL IMAGE FAILED:",
        error,
      );
    }
  }

  // Periksa kembali setelah proses async selesai.
  if (
    previewExecutionVersionRef.current !== executionVersion
  ) {
    return;
  }

  setPreviewModal({
    title,
    description,
    imageUrl,
  });

  console.log("PLAY PREVIEW — MODAL OPENED:", title);
}

function startTextureScroll(action: BehaviorAction): boolean {
  const targetObjectId = action.targetObjectId;

  if (!targetObjectId) {
    console.warn(
      "TEXTURE SCROLL — TARGET OBJECT MISSING",
    );
    return false;
  }

  const targetWrapper = modelRefs.current[targetObjectId];

  if (!targetWrapper) {
    console.warn(
      "TEXTURE SCROLL — TARGET OBJECT NOT FOUND:",
      targetObjectId,
    );
    return false;
  }

  const axis = action.textureScrollAxis ?? "x";
  const speed = action.textureScrollSpeed ?? 0.2;

  const textures = new Set<THREE.Texture>();

  targetWrapper.traverse((object) => {
    const mesh = object as THREE.Mesh;

    if (!mesh.isMesh || !mesh.material) {
      return;
    }

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        }
      }
    }
  });

  if (textures.size === 0) {
    console.warn(
      "TEXTURE SCROLL — NO TEXTURE FOUND:",
      targetObjectId,
    );
    return false;
  }

for (const texture of textures) {
  const existing = previewTextureScrollRef.current.get(texture);

  // Simpan kondisi awal hanya saat texture pertama kali didaftarkan.
  const originalState = existing ?? {
    originalOffsetX: texture.offset.x,
    originalOffsetY: texture.offset.y,
    originalWrapS: texture.wrapS,
    originalWrapT: texture.wrapT,
  };

  if (axis === "x") {
    texture.wrapS = THREE.RepeatWrapping;
  } else {
    texture.wrapT = THREE.RepeatWrapping;
  }

  texture.needsUpdate = true;

  previewTextureScrollRef.current.set(texture, {
    axis,
    speed,
    ...originalState,
  });
}

  console.log("TEXTURE SCROLL — STARTED", {
    targetObjectId,
    axis,
    speed,
    textureCount: textures.size,
  });

  return true;
}

async function executePreviewActions(
  actions: BehaviorAction[],
  executionVersion: number,
) {
  console.log(
    "PLAY PREVIEW — EXECUTOR STARTED:",
    actions.length,
    "actions",
  );

  for (const action of actions) {
    if (
      previewExecutionVersionRef.current !==
      executionVersion
    ) {
      console.log(
        "PLAY PREVIEW — EXECUTION CANCELLED",
      );
      return;
    }

    switch (action.type) {
   case "play_animation": {
  const targetObjectId = action.targetObjectId;

  // Jalankan langsung jika tidak perlu menunggu.
  if (
    !action.waitUntilComplete ||
    action.loopMode === "loop" ||
    !targetObjectId
  ) {
    playBehaviorAnimation(action);
    break;
  }

  // Jalankan animasi terlebih dahulu.
  // Fungsi ini juga membatalkan penantian animasi lama.
  const started = playBehaviorAnimation(action);

  if (!started) {
    console.warn(
      "PLAY PREVIEW — ANIMATION FAILED TO START:",
      targetObjectId,
    );
    return;
  }

  // Setelah animasi lama dibatalkan, barulah
  // daftarkan Promise untuk animasi yang baru.
  const completionPromise = new Promise<boolean>(
    (resolve) => {
      animationCompletionRef.current[targetObjectId] = {
        resolve,
      };
    },
  );

  console.log(
    "PLAY PREVIEW — WAITING FOR ANIMATION:",
    targetObjectId,
  );

  const completed = await completionPromise;

  if (
    !completed ||
    previewExecutionVersionRef.current !==
      executionVersion
  ) {
    console.log(
      "PLAY PREVIEW — ANIMATION WAIT CANCELLED:",
      targetObjectId,
    );
    return;
  }

  console.log(
    "PLAY PREVIEW — ANIMATION WAIT COMPLETED:",
    targetObjectId,
  );

  break;
}
case "show_object": {
  setBehaviorObjectVisibility(action, true);
  break;
}

case "hide_object": {
  setBehaviorObjectVisibility(action, false);
  break;
}
case "despawn_object": {
  despawnBehaviorObject(action);
  break;
}
case "play_audio": {
  // Tanpa Wait Until Complete:
  // Audio berjalan tanpa menahan action berikutnya.
if (
  !action.waitUntilComplete ||
  action.audioLoopMode === "loop"
) {
  void playBehaviorAudio(action, executionVersion);
  break;
}

  // Dengan Wait Until Complete:
  // Tunggu sampai audio selesai.
  console.log("PLAY PREVIEW — EXECUTOR WAITING FOR AUDIO");

  const completed = await playBehaviorAudio(
    action,
    executionVersion,
  );

  if (
    !completed ||
    previewExecutionVersionRef.current !== executionVersion
  ) {
    console.log(
      "PLAY PREVIEW — EXECUTOR AUDIO WAIT CANCELLED",
    );
    return;
  }

  console.log(
    "PLAY PREVIEW — EXECUTOR AUDIO WAIT COMPLETED",
  );

  break;
}

case "show_modal": {
  // Modal berjalan tanpa menunggu pengguna menekan Close.
  void showBehaviorModal(action, executionVersion);

  break;
}

case "set_variable": {
  executeSetVariable(action);
  break;
}

case "spawn_object": {
  const spawned = executeSpawnObject(action);

  if (!spawned) {
    console.warn(
      "PLAY PREVIEW — SPAWN FAILED:",
      action.targetObjectId,
    );
    return;
  }

  // Tunggu hanya jika diminta dan animasi Spawn menggunakan mode Once.
  if (
    action.waitUntilComplete &&
    action.spawnLoopMode === "once"
  ) {

const spawnedInstance = spawned;

    if (!spawnedInstance) {
      console.warn(
        "PLAY PREVIEW — SPAWN INSTANCE NOT FOUND FOR WAIT",
      );
      return;
    }

    const playback =
      previewSpawnPlaybackRef.current.get(
        spawnedInstance,
      );

    // Jika Spawn tidak memiliki animasi playback,
    // tidak ada yang perlu ditunggu.
    if (playback) {
      const completionPromise = new Promise<boolean>(
        (resolve) => {
          spawnAnimationCompletionRef.current.set(
            spawnedInstance,
            { resolve },
          );
        },
      );

      console.log(
        "PLAY PREVIEW — WAITING FOR SPAWN ANIMATION:",
        spawnedInstance.name,
      );

      const completed = await completionPromise;

      if (
        !completed ||
        previewExecutionVersionRef.current !== executionVersion
      ) {
        console.log(
          "PLAY PREVIEW — SPAWN ANIMATION WAIT CANCELLED:",
          spawnedInstance.name,
        );
        return;
      }

      console.log(
        "PLAY PREVIEW — SPAWN ANIMATION WAIT COMPLETED:",
        spawnedInstance.name,
      );
    }
  }

  break;
}

case "scroll_texture": {
  startTextureScroll(action);
  break;
}

      default:
        console.log(
          "PLAY PREVIEW — ACTION NOT IMPLEMENTED YET:",
          action.type,
        );
        break;
    }
  }

  console.log(
    "PLAY PREVIEW — EXECUTOR FINISHED",
  );
}

function stopSelectedAnimation() {
  if (!selectedObjectId) return;

  const objectId = selectedObjectId;
  const mixer = animationMixers.current[objectId];

  delete animationPlaybackRef.current[objectId];

  if (!mixer) return;

  mixer.stopAllAction();

  setIsAnimationPlaying((previous) => ({
    ...previous,
    [objectId]: false,
  }));
}

function stopPreviewAnimations() {
previewExecutionVersionRef.current += 1;
sceneStartTriggeredRef.current = false;
collisionPairsRef.current.clear();
collisionSourcesRef.current.clear();
// Tutup dan bersihkan Show Modal saat Stop Preview.
setPreviewModal(null);
// Reset seluruh variabel sementara saat Stop Preview.
previewVariablesRef.current = {};

console.log(
  "PLAY PREVIEW — ALL VARIABLES RESET",
);

// Batalkan seluruh Wait Until Complete animasi Spawn.
for (const spawnedWrapper of [
  ...spawnAnimationCompletionRef.current.keys(),
]) {
  resolveSpawnAnimationCompletion(
    spawnedWrapper,
    false,
  );
}

console.log(
  "PLAY PREVIEW — ALL SPAWN ANIMATION WAITS CANCELLED",
);

// Hentikan dan bersihkan seluruh AnimationMixer Spawn.
for (const spawnMixer of previewSpawnMixersRef.current.values()) {
  spawnMixer.stopAllAction();
  spawnMixer.uncacheRoot(spawnMixer.getRoot());
}

// Kosongkan daftar AnimationMixer Spawn.
previewSpawnMixersRef.current.clear();

// Bersihkan seluruh pengaturan playback Spawn.
previewSpawnPlaybackRef.current.clear();

console.log(
  "PLAY PREVIEW — ALL SPAWN PLAYBACKS CLEARED",
);

console.log(
  "PLAY PREVIEW — ALL SPAWN MIXERS CLEARED",
);

// Hapus seluruh instance Spawn dari Three.js Scene.
for (const spawnedObject of previewSpawnedObjectsRef.current) {
  spawnedObject.removeFromParent();
}
// Kosongkan daftar instance Spawn.
previewSpawnedObjectsRef.current = [];

// Hapus seluruh referensi ID Spawn.
previewSpawnInstancesRef.current.clear();

console.log(
  "PLAY PREVIEW — SPAWN INSTANCE REGISTRY CLEARED",
);

console.log(
  "PLAY PREVIEW — ALL SPAWNED OBJECTS REMOVED",
);

  // Batalkan semua Promise Prevent Overlap yang masih aktif.
for (const cancel of previewOnceAudioCancelRefs.current.values()) {
  cancel();
}

previewOnceAudioCancelRefs.current.clear();

console.log(
  "PLAY PREVIEW — ALL ONCE AUDIO COMPLETIONS CANCELLED",
);
// Batalkan semua proses Wait Until Complete audio.
for (const cancelWait of previewAudioWaitCancelRefs.current.values()) {
  cancelWait();
}

previewAudioWaitCancelRefs.current.clear();

console.log("PLAY PREVIEW — ALL AUDIO WAITS CANCELLED");

for (const audio of previewAudioRefs.current) {
  audio.pause();
  audio.currentTime = 0;
}

previewAudioRefs.current.clear();

// Bersihkan registry audio Loop saat Stop Preview.
previewLoopAudioRefs.current.clear();

// Bersihkan status audio Loop yang masih loading.
previewLoopAudioLoadingRefs.current.clear();

// Bersihkan registry Prevent Overlap untuk Play Once.
previewOnceAudioRefs.current.clear();
previewOnceAudioLoadingRefs.current.clear();

// Hapus referensi Promise audio Play Once.
previewOnceAudioCompletionRefs.current.clear();

console.log(
  "PLAY PREVIEW — ONCE AUDIO REGISTRIES CLEARED",
);

console.log(
  "PLAY PREVIEW — ALL AUDIO LOOP REGISTRIES CLEARED",
);

console.log(
  "PLAY PREVIEW — ALL PREVIEW AUDIO STOPPED",
);

// Restore semua texture ke kondisi sebelum Play Preview.
for (const [texture, scroll] of previewTextureScrollRef.current) {
  texture.offset.set(
    scroll.originalOffsetX,
    scroll.originalOffsetY,
  );

  texture.wrapS = scroll.originalWrapS;
  texture.wrapT = scroll.originalWrapT;

  texture.needsUpdate = true;
}

// Kosongkan registry Texture Scrolling.
previewTextureScrollRef.current.clear();

console.log(
  "PLAY PREVIEW — ALL TEXTURE SCROLLING RESTORED",
);

  for (const objectId of previewAnimatedObjectIdsRef.current) {
    resolveAnimationCompletion(objectId, false);

    const mixer = animationMixers.current[objectId];

    if (!mixer) continue;

    delete animationPlaybackRef.current[objectId];

    mixer.stopAllAction();

    setIsAnimationPlaying((previous) => ({
      ...previous,
      [objectId]: false,
    }));
  }

  previewAnimatedObjectIdsRef.current.clear();

  console.log(
    "PLAY PREVIEW — ALL PREVIEW ANIMATIONS STOPPED",
  );

  // Kembalikan visibilitas objek sesuai Scene Editor.
  // Hanya dijalankan ketika fungsi stop dipanggil.
  for (const object of objects) {
    const wrapper = modelRefs.current[object.id];

    if (!wrapper) continue;

    wrapper.visible = object.visible;
  }

  console.log(
    "PLAY PREVIEW — OBJECT VISIBILITY RESTORED",
  );
}

// Kembalikan visibilitas sesuai pengaturan Scene Editor.

useEffect(() => {
  if (!isPlayPreview) {
    stopPreviewAnimations();
  }
}, [isPlayPreview]);

// Jalankan Behavior On Scene Start setelah seluruh GLB siap.
useEffect(() => {
  if (!isPlayPreview || !isSceneModelsReady) {
    return;
  }

  // Cegah trigger berjalan berulang dalam satu sesi Preview.
  if (sceneStartTriggeredRef.current) {
    return;
  }

  const startBehaviors = sceneBehaviorsRef.current.filter(
    (behavior) =>
      behavior.enabled &&
      behavior.trigger_type === "on_scene_start",
  );

  // Tandai sudah dijalankan sebelum mengeksekusi action.
  sceneStartTriggeredRef.current = true;

  console.log(
    "PLAY PREVIEW — ON SCENE START:",
    startBehaviors.length,
    "behaviors",
  );

  const executionVersion =
    previewExecutionVersionRef.current;

  for (const behavior of startBehaviors) {
    void executePreviewActions(
      behavior.actions,
      executionVersion,
    );
  }
}, [isPlayPreview, isSceneModelsReady]);

useEffect(() => {
  if (!isPlayPreview || !previewActionBatch) {
    return;
  }

  if (
    lastPreviewCommandIdRef.current ===
    previewActionBatch.id
  ) {
    return;
  }

  lastPreviewCommandIdRef.current =
    previewActionBatch.id;

  const executionVersion =
    previewExecutionVersionRef.current;

  void executePreviewActions(
    previewActionBatch.actions,
    executionVersion,
  );
}, [previewActionBatch, isPlayPreview]);
 
  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    // Menandai apakah instance scene ini masih aktif.
let isSceneActive = true;

    const scene = new THREE.Scene();

    scene.background = new THREE.Color(0x202020);

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth /
        container.clientHeight,
      0.1,
      1000,
    );

    camera.position.set(0, 1, 3);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
    });

    const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

let pointerDownPosition: {
  x: number;
  y: number;
} | null = null;

let activePointerId: number | null = null;

    const controls = new OrbitControls(
      camera,
      renderer.domElement,
    );

    controls.enableDamping = true;
    controls.target.set(0, 0, 0);

    const transformControls = new TransformControls(
  camera,
  renderer.domElement,
);

transformControls.setMode(transformMode); 
transformControlsRef.current = transformControls;
scene.add(transformControls.getHelper());

// scene.add(transformControls);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 2),
    );

    renderer.setSize(
      container.clientWidth,
      container.clientHeight,
    );

    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(
      0xffffff,
      2,
    );

    scene.add(ambientLight);

    const directionalLight =
      new THREE.DirectionalLight(
        0xffffff,
        2,
      );

    directionalLight.position.set(3, 5, 3);

    scene.add(directionalLight);

    const gridHelper = new THREE.GridHelper(
      10,
      10,
    );

    scene.add(gridHelper);


const loader = new GLTFLoader();

// Reset status kesiapan saat scene dibuat ulang.
setIsSceneModelsReady(false);
sceneStartTriggeredRef.current = false;

// Kosongkan referensi lama sebelum memuat ulang objek.
modelRefs.current = {};

// Catat semua objek yang memiliki URL GLB.
const pendingModelIds = new Set(
  objects
    .filter((object) => Boolean(objectModelUrls[object.id]))
    .map((object) => object.id),
);

// Jika tidak ada GLB yang perlu dimuat, scene langsung siap.
if (pendingModelIds.size === 0) {
  setIsSceneModelsReady(true);
}

// Tandai satu model selesai diproses.
function markModelLoadComplete(objectId: string) {
  pendingModelIds.delete(objectId);

  if (pendingModelIds.size === 0) {
    console.log("SCENE MODELS READY");
    setIsSceneModelsReady(true);
  }
}

// Pasangkan semua wrapper berdasarkan parent_id.
// Fungsi ini dijalankan setiap kali satu GLB selesai dimuat.
function syncObjectHierarchy() {
  for (const object of objects) {
    const child = modelRefs.current[object.id];

    if (!child) continue;

    const parent = object.parent_id
      ? modelRefs.current[object.parent_id]
      : null;

    if (parent && parent !== child) {
      parent.add(child);
    } else {
      scene.add(child);
    }
  }
}

for (const object of objects) {
  const url = objectModelUrls[object.id];

  if (!url) continue;

loader.load(
  url,
  (gltf) => {
    // Abaikan hasil loading dari scene yang sudah dibersihkan.
    if (!isSceneActive) {
      console.log(
        "GLB LOAD IGNORED — OLD SCENE:",
        object.name,
      );
      return;
    }

    console.log("GLB LOADED:", object.name, gltf);

      // Wrapper mewakili satu objek dalam CMS.
      const wrapper = new THREE.Group();

      
     
const loadedAnimationNames = gltf.animations.map(
  (clip) => clip.name || "Unnamed Animation",
);

setAnimationNames((previous) => ({
  ...previous,
  [object.id]: loadedAnimationNames,
}));

onAnimationNamesChangeRef.current?.(
  object.id,
  loadedAnimationNames,
);

const loadedAnimationMetadata = gltf.animations.map(
  (clip, index) => ({
    name: loadedAnimationNames[index],
    duration: clip.duration,
  }),
);

onAnimationMetadataChangeRef.current?.(
  object.id,
  loadedAnimationMetadata,
);

setIsAnimationPlaying((previous) => ({
  ...previous,
  [object.id]: false,
}));

setSelectedAnimation((previous) => ({
  ...previous,
  [object.id]: "",
}));

setAnimationClips((previous) => ({
  ...previous,
  [object.id]: gltf.animations,
}));

// Simpan AnimationClip ke ref agar dapat diakses
// langsung oleh runtime Spawn Object.
animationClipsRef.current[object.id] = gltf.animations;

      if (gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(gltf.scene);

        animationMixers.current[object.id] = mixer;
      }


      wrapper.name = object.name;
      wrapper.position.set(
        object.position_x,
        object.position_y,
        object.position_z,
      );

      wrapper.rotation.set(
        object.rotation_x,
        object.rotation_y,
        object.rotation_z,
      );

      wrapper.scale.set(
        object.scale_x,
        object.scale_y,
        object.scale_z,
      );

      wrapper.visible = object.visible;
      wrapper.userData.sceneObjectId = object.id;

      // GLB menjadi isi wrapper, bukan objek root scene.
      wrapper.add(gltf.scene);

      // TransformControls akan menggunakan wrapper ini.
      modelRefs.current[object.id] = wrapper;

      // Parent mungkin sudah selesai dimuat,
      // atau justru baru selesai setelah child.
      syncObjectHierarchy();

      console.log("GLB WRAPPER:", object.name, wrapper);

      // Parent mungkin sudah selesai dimuat,
// atau justru baru selesai setelah child.
syncObjectHierarchy();

console.log("GLB WRAPPER:", object.name, wrapper);

// Tandai model ini selesai dimuat.
markModelLoadComplete(object.id);
    },
    (progress) => {
        if (!isSceneActive) return;
      console.log(
        "GLB LOADING:",
        object.name,
        progress.loaded,
        progress.total,
      );
    },
(error) => {
  if (!isSceneActive) return;

  console.error(
    "FAILED TO LOAD GLB:",
    object.name,
    error,
  );

  // Tetap tandai selesai agar loading tidak menggantung.
  markModelLoadComplete(object.id);
},
  );
}


transformControls.addEventListener(
  "dragging-changed",
  (event) => {
    controls.enabled = !event.value;
  },
);

function handlePointerDown(event: PointerEvent) {
  if (!isPlayPreviewRef.current) return;

  if (event.button !== 0) return;

  activePointerId = event.pointerId;

  pointerDownPosition = {
    x: event.clientX,
    y: event.clientY,
  };
}

function handlePointerUp(event: PointerEvent) {
  if (!isPlayPreviewRef.current) return;

  if (
    activePointerId !== event.pointerId ||
    !pointerDownPosition
  ) {
    return;
  }

  const distance = Math.hypot(
    event.clientX - pointerDownPosition.x,
    event.clientY - pointerDownPosition.y,
  );

  pointerDownPosition = null;
  activePointerId = null;

  // Gerakan lebih dari 6 piksel dianggap drag.
  if (distance > 6) return;

  const rect =
    renderer.domElement.getBoundingClientRect();

  if (rect.width === 0 || rect.height === 0) {
    return;
  }

  pointer.x =
    ((event.clientX - rect.left) / rect.width) * 2 - 1;

  pointer.y =
    -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  // Raycast hanya terhadap wrapper objek CMS.
  const rootObjects = Object.values(
    modelRefs.current,
  ).filter((model) => model.parent === scene);

  const intersections = raycaster.intersectObjects(
    rootObjects,
    true,
  );

  for (const intersection of intersections) {
    let current: THREE.Object3D | null =
      intersection.object;

    // Cari wrapper CMS terdekat.
    while (current) {
      const objectId =
        current.userData.sceneObjectId as
          | string
          | undefined;

      if (objectId) {
        const targetObject = objects.find(
          (object) => object.id === objectId,
        );

     const wrapper = modelRefs.current[objectId];

// Pastikan objek benar-benar terlihat saat Preview.
// Periksa juga seluruh parent karena objek CMS
// dapat berada di dalam hierarchy objek lain.
let isActuallyVisible = Boolean(wrapper);

let visibilityNode: THREE.Object3D | null =
  wrapper ?? null;

while (visibilityNode) {
  if (!visibilityNode.visible) {
    isActuallyVisible = false;
    break;
  }

  visibilityNode = visibilityNode.parent;
}

if (
  targetObject &&
  isActuallyVisible
) {
  console.log(
    "PLAY PREVIEW — OBJECT TAP:",
    targetObject.name,
    objectId,
  );

  onObjectTapRef.current?.(objectId);
  return;
}
      }

      current = current.parent;
    }
  }
}

function handlePointerCancel() {
  pointerDownPosition = null;
  activePointerId = null;
}

renderer.domElement.addEventListener(
  "pointerdown",
  handlePointerDown,
);

renderer.domElement.addEventListener(
  "pointerup",
  handlePointerUp,
);

renderer.domElement.addEventListener(
  "pointercancel",
  handlePointerCancel,
);
  
const clock = new THREE.Clock();
let animationFrameId = 0;

function animate() {
  animationFrameId = requestAnimationFrame(animate);
  const delta = clock.getDelta();

// Update Animated Texture Scrolling.
for (const [texture, scroll] of previewTextureScrollRef.current) {
  if (scroll.axis === "x") {
    texture.offset.x += scroll.speed * delta;
  } else {
    texture.offset.y += scroll.speed * delta;
  }
}

// Update AnimationMixer setiap instance Spawn.
for (const [spawnedWrapper, spawnMixer] of
  previewSpawnMixersRef.current.entries()) {

const playback =
  previewSpawnPlaybackRef.current.get(spawnedWrapper);

// Jika Spawn tidak memiliki playback khusus,
// cukup update mixer seperti biasa.
if (!playback) {
  spawnMixer.update(delta);
  continue;
}

// Update hanya sampai batas End Frame.
const remainingTime =
  playback.endTime - playback.action.time;

const safeDelta = Math.max(
  0,
  Math.min(delta, remainingTime),
);

spawnMixer.update(safeDelta);

  if (!playback) continue;

  const {
    action,
    startTime,
    endTime,
    loopMode,
  } = playback;

  // Belum mencapai End Frame.
  if (action.time < endTime) continue;

  if (loopMode === "loop") {
    // Kembali ke Start Frame.
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();

    action.time = startTime;

    // Terapkan pose Start Frame.
    spawnMixer.update(0);

} else {
  action.time = endTime;
  action.paused = true;
  spawnMixer.update(0);

  previewSpawnPlaybackRef.current.delete(
    spawnedWrapper,
  );

  // Beri tahu executor bahwa animasi Spawn selesai.
  resolveSpawnAnimationCompletion(
    spawnedWrapper,
    true,
  );

  console.log(
    "PLAY PREVIEW — SPAWN ANIMATION FINISHED:",
    spawnedWrapper.name,
  );
}
}

  for (const [objectId, mixer] of Object.entries(
    animationMixers.current,
  )) {
    mixer.update(delta);

    const playback =
      animationPlaybackRef.current[objectId];

    if (!playback) continue;

    const { action, startTime, endTime, loopMode } =
      playback;

    if (action.time < endTime) continue;

    if (loopMode === "loop") {
      // Ulangi hanya rentang frame yang dipilih.
      action.reset();
      action.play();
      action.time = startTime;

      // Terapkan pose awal rentang yang baru.
      mixer.update(0);
    } else {
      // Berhenti tepat pada End Frame.
      action.time = endTime;
      action.paused = true;

      mixer.update(0);

      delete animationPlaybackRef.current[objectId];

// Beri tahu executor bahwa animasi telah selesai.
resolveAnimationCompletion(objectId, true);

      setIsAnimationPlaying((previous) => ({
        ...previous,
        [objectId]: false,
      }));
    }
  }
if (isPlayPreviewRef.current) {
  detectPreviewCollisions(
    previewExecutionVersionRef.current,
  );
}
  controls.update();
  renderer.render(scene, camera);
}

animate();


function handleResize() {
  if (!container) {
    return;
  }

  const width = container.clientWidth;
      const height = container.clientHeight;

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      renderer.setSize(width, height);
    }

    window.addEventListener(
      "resize",
      handleResize,
    );

    return () => {
        isSceneActive = false;
      window.removeEventListener(
        "resize",
        handleResize,
      );

      renderer.domElement.removeEventListener(
  "pointerdown",
  handlePointerDown,
);

renderer.domElement.removeEventListener(
  "pointerup",
  handlePointerUp,
);

renderer.domElement.removeEventListener(
  "pointercancel",
  handlePointerCancel,
);


cancelAnimationFrame(animationFrameId);

// Bersihkan seluruh AnimationMixer Spawn
// ketika Three.js Scene dibongkar.
for (const spawnMixer of previewSpawnMixersRef.current.values()) {
  spawnMixer.stopAllAction();
  spawnMixer.uncacheRoot(spawnMixer.getRoot());
}

// Kosongkan registry mixer dan playback Spawn.
previewSpawnMixersRef.current.clear();
previewSpawnPlaybackRef.current.clear();

// Lepaskan seluruh instance Spawn dari scene.
for (const spawnedObject of previewSpawnedObjectsRef.current) {
  spawnedObject.removeFromParent();
}

previewSpawnedObjectsRef.current = [];

// Bersihkan registry ID ketika Three.js Scene dibongkar.
previewSpawnInstancesRef.current.clear();

console.log(
  "SCENE CLEANUP — ALL SPAWN RESOURCES CLEARED",
);
for (const mixer of Object.values(
  animationMixers.current,
)) {
  mixer.stopAllAction();
  mixer.uncacheRoot(mixer.getRoot());
}

animationMixers.current = {};
modelRefs.current = {};
transformControlsRef.current = null;

transformControls.dispose();

controls.dispose();
renderer.dispose();

if (renderer.domElement.parentNode === container) {
  container.removeChild(renderer.domElement);
}
   
    };
}, [objects, objectModelUrls]);


useEffect(() => {
  const transformControls =
    transformControlsRef.current;

  if (!transformControls) return;

  // Saat Play Preview, gizmo tidak boleh digunakan.
if (isPlayPreview) {
  transformControls.detach();
  transformControls.enabled = false;
  return;
}

// Saat kembali ke Edit Mode, aktifkan kembali gizmo.
transformControls.enabled = true;

  transformControls.setMode(transformMode);

  if (!selectedObjectId) {
    transformControls.detach();
    return;
  }

  const selectedObject = objects.find(
    (object) => object.id === selectedObjectId,
  );

  if (!selectedObject || selectedObject.locked) {
    transformControls.detach();
    return;
  }

  const selectedModel =
    modelRefs.current[selectedObjectId];

  if (selectedModel) {
    transformControls.attach(selectedModel);
  } else {
    transformControls.detach();
  }
}, [
  selectedObjectId,
  transformMode,
  objects,
  isPlayPreview,
]);


useEffect(() => {
  if (!selectedObjectId) return;

  const model = modelRefs.current[selectedObjectId];

  if (!model) return;

  if (position) {
    model.position.set(
      position.x,
      position.y,
      position.z,
    );
  }

  if (rotation) {
    model.rotation.set(
      rotation.x,
      rotation.y,
      rotation.z,
    );
  }

  if (scale) {
    model.scale.set(
      scale.x,
      scale.y,
      scale.z,
    );
  }
}, [
  selectedObjectId,
  position?.x,
  position?.y,
  position?.z,
  rotation?.x,
  rotation?.y,
  rotation?.z,
  scale?.x,
  scale?.y,
  scale?.z,
]);


useEffect(() => {
  function handleKeyDown(event: KeyboardEvent) {
    if (isPlayPreview) return;
    const target = event.target as HTMLElement | null;

    if (
      target?.tagName === "INPUT" ||
      target?.tagName === "TEXTAREA" ||
      target?.tagName === "SELECT"
    ) {
      return;
    }

    if (event.key.toLowerCase() === "w") {
      setTransformMode("translate");
    }

    if (event.key.toLowerCase() === "e") {
      setTransformMode("rotate");
    }

    if (event.key.toLowerCase() === "r") {
      setTransformMode("scale");
    }
  }

  window.addEventListener("keydown", handleKeyDown);

  return () => {
    window.removeEventListener(
      "keydown",
      handleKeyDown,
    );
  };
}, [isPlayPreview]);
  return (
  <div className="relative h-full w-full">
   <div className="absolute left-3 top-3 z-10 flex gap-1 rounded-md border bg-background p-1 shadow-sm">
  <Button
    type="button"
    size="sm"
    disabled={isPlayPreview}
    variant={
      transformMode === "translate"
        ? "default"
        : "ghost"
    }
    onClick={() => setTransformMode("translate")}
  >
    Move
  </Button>

  <Button
    type="button"
    size="sm"
    variant={
      transformMode === "rotate"
        ? "default"
        : "ghost"
    }
    onClick={() => setTransformMode("rotate")}
  >
    Rotate
  </Button>

  <Button
    type="button"
    size="sm"
    variant={
      transformMode === "scale"
        ? "default"
        : "ghost"
    }
    onClick={() => setTransformMode("scale")}
  >
    Scale
  </Button>
</div>

    <div
      ref={containerRef}
      className="h-full w-full"
    />
    
<div className="absolute right-3 top-3 z-10 w-64 space-y-3 rounded-md border bg-background p-3 shadow-sm">
  <h3 className="text-sm font-semibold">
    Animation Inspector
  </h3>

  {!selectedObjectId ? (
    <p className="text-xs text-muted-foreground">
      Pilih objek di Hierarchy terlebih dahulu.
    </p>
  ) : (animationNames[selectedObjectId] ?? []).length === 0 ? (
    <p className="text-xs text-muted-foreground">
      Objek ini tidak memiliki animasi GLB.
    </p>
  ) : (
    <>
      <select
        className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
        value={selectedAnimation[selectedObjectId] ?? ""}
        onChange={(event) => {
          const value = event.target.value;

          setSelectedAnimation((previous) => ({
            ...previous,
            [selectedObjectId]: value,
          }));
        }}
      >
        <option value="">Pilih animasi...</option>

        {(animationNames[selectedObjectId] ?? []).map(
          (name, index) => (
            <option key={`${name}-${index}`} value={name}>
              {name}
            </option>
          ),
        )}
      </select>
      
<select
  className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
  value={animationLoopMode[selectedObjectId] ?? "loop"}
  onChange={(event) => {
    const value = event.target.value as "loop" | "once";

    setAnimationLoopMode((previous) => ({
      ...previous,
      [selectedObjectId]: value,
    }));
  }}
>
  <option value="loop">Loop</option>
  <option value="once">Play Once</option>
</select>


<div className="grid grid-cols-2 gap-2">
  <label className="space-y-1 text-xs">
    <span className="text-muted-foreground">
      Start Frame (24 FPS)
    </span>
    <input
      type="number"
      min={0}
      step={1}
      className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
      value={animationStartFrames[selectedObjectId] ?? 0}
      onChange={(event) => {
        const value = Math.max(
          0,
          Math.floor(Number(event.target.value) || 0),
        );

        setAnimationStartFrames((previous) => ({
          ...previous,
          [selectedObjectId]: value,
        }));
      }}
    />
  </label>

  <label className="space-y-1 text-xs">
    <span className="text-muted-foreground">
      End Frame (24 FPS)
    </span>
    <input
      type="number"
      min={1}
      step={1}
      className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
      value={
        animationEndFrames[selectedObjectId] ??
        Math.max(
          1,
          Math.ceil(
            (
              animationClips[selectedObjectId]?.find(
                (clip) =>
                  clip.name ===
                  selectedAnimation[selectedObjectId],
              )?.duration ?? 1
            ) * TIMELINE_FPS,
          ),
        )
      }
      onChange={(event) => {
        const value = Math.max(
          1,
          Math.floor(Number(event.target.value) || 1),
        );

        setAnimationEndFrames((previous) => ({
          ...previous,
          [selectedObjectId]: value,
        }));
      }}
    />
  </label>
</div>


      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          className="flex-1"
          disabled={
            !selectedAnimation[selectedObjectId] ||
            isAnimationPlaying[selectedObjectId] === true
          }
          onClick={playSelectedAnimation}
        >
          Play
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="flex-1"
          disabled={!isAnimationPlaying[selectedObjectId]}
          onClick={stopSelectedAnimation}
        >
          Stop
        </Button>
      </div>
      </>
    )}
  </div>

  {/* Show Modal — Play Preview */}
  {isPlayPreview && previewModal && (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={previewModal.title || "Information"}
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h3 className="text-base font-semibold">
            {previewModal.title}
          </h3>

          <button
            type="button"
            onClick={() => setPreviewModal(null)}
            aria-label="Close modal"
            className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          >
            ✕
          </button>
        </div>

        {/* Modal Content */}
        <div className="space-y-3 overflow-y-auto p-4">
          {previewModal.imageUrl && (
            <img
              src={previewModal.imageUrl}
              alt={previewModal.title || "Modal image"}
              className="max-h-64 w-full rounded-lg object-contain"
            />
          )}

          {previewModal.description && (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700">
              {previewModal.description}
            </p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t border-gray-200 p-3">
          <button
            type="button"
            onClick={() => setPreviewModal(null)}
            className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )}

</div>
);
}