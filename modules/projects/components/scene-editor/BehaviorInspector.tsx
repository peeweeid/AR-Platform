
"use client";

import { useEffect, useState } from "react";
import type {
  BehaviorAction,
  BehaviorActionType,
  BehaviorTriggerType,
  SceneBehavior,
} from "../../types/sceneBehavior";

import type { SceneObject } from "../../types/sceneObject";
import type { Asset } from "../../types/asset";
import { getAssets } from "../../services/assetService";
import {
  createSceneBehavior,
  deleteSceneBehavior,
  getObjectBehaviors,
  updateSceneBehavior,
  updateBehaviorActions,
} from "../../services/sceneBehaviorService";

const ACTION_OPTIONS: {
  value: BehaviorActionType;
  label: string;
}[] = [
  { value: "play_animation", label: "Play Animation" },
  { value: "show_object", label: "Show Object" },
  { value: "hide_object", label: "Hide Object" },
  { value: "play_audio", label: "Play Audio" },
  { value: "show_modal", label: "Show Modal" },
  { value: "set_variable", label: "Set Variable" },
  { value: "spawn_object", label: "Spawn Object" },
  { value: "despawn_object", label: "Despawn Object" },
  { value: "scroll_texture", label: "Scroll Texture" },
];
const VARIABLE_OPERATION_OPTIONS = [
  { value: "set", label: "Set (=)" },
  { value: "add", label: "Add (+)" },
  { value: "subtract", label: "Subtract (-)" },
] as const;
interface BehaviorInspectorProps {
  projectId: string;
  sceneId: string;
  objectId: string;
  objects: SceneObject[];
  objectAnimationNames: Record<string, string[]>;
  objectAnimationMetadata: Record<
    string,
    { name: string; duration: number }[]
  >;
}

export function BehaviorInspector({
    projectId,
  sceneId,
  objectId,
  objects,
  objectAnimationNames,
  objectAnimationMetadata,
}: BehaviorInspectorProps) {
  const [behaviors, setBehaviors] = useState<SceneBehavior[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
const [audioAssets, setAudioAssets] = useState<Asset[]>([]);
const [audioLoading, setAudioLoading] = useState(false);
// Asset gambar untuk Show Modal.
const [imageAssets, setImageAssets] = useState<Asset[]>([]);
const [imageLoading, setImageLoading] = useState(false);
// Draft lokal untuk input Show Modal.
const [modalDrafts, setModalDrafts] = useState<
  Record<
    string,
    {
      title: string;
      description: string;
      modalImageAssetId?: string;
    }
  >
>({});

// Draft konfigurasi Set Variable.
// Tidak langsung disimpan saat pengguna mengetik.
const [variableDrafts, setVariableDrafts] = useState<
  Record<
    string,
    {
      name: string;
      value: string;
    }
  >
>({});

// Draft lokal Spawn Offset X, Y, Z.
// Tidak langsung menyimpan ke database saat mengetik.
const [spawnOffsetDrafts, setSpawnOffsetDrafts] = useState<
  Record<
    string,
    {
      x?: string;
      y?: string;
      z?: string;
    }
  >
>({});
// Draft lokal Spawn Rotation X, Y, Z.
// Nilai menggunakan derajat (degrees).
const [spawnRotationDrafts, setSpawnRotationDrafts] = useState<
  Record<
    string,
    {
      x?: string;
      y?: string;
      z?: string;
    }
  >
>({});

// Draft lokal Spawn Scale X, Y, Z.
// Nilai 1 berarti ukuran mengikuti objek sumber.
const [spawnScaleDrafts, setSpawnScaleDrafts] = useState<
  Record<
    string,
    {
      x?: string;
      y?: string;
      z?: string;
    }
  >
>({});

// Draft Start Frame dan End Frame untuk animasi Spawn.
const [spawnAnimationFrameDrafts, setSpawnAnimationFrameDrafts] =
  useState<
    Record<string, { start?: string; end?: string }>
  >({});

// Timer autosave Show Modal.

useEffect(() => {
  let cancelled = false;

  async function loadAudioAssets() {
    setAudioLoading(true);
    setAudioAssets([]);

    try {
      const assets = await getAssets(projectId);

      if (!cancelled) {
        setAudioAssets(
          assets.filter(
            (asset) => asset.asset_type === "audio",
          ),
        );
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load audio assets.",
        );
      }
    } finally {
      if (!cancelled) {
        setAudioLoading(false);
      }
    }
  }

  void loadAudioAssets();

  return () => {
    cancelled = true;
  };
}, [projectId]);

useEffect(() => {
  let cancelled = false;

  async function loadImageAssets() {
    setImageLoading(true);
    setImageAssets([]);

    try {
      const assets = await getAssets(projectId);

      if (!cancelled) {
        setImageAssets(
          assets.filter(
            (asset) => asset.asset_type === "image",
          ),
        );
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load image assets.",
        );
      }
    } finally {
      if (!cancelled) {
        setImageLoading(false);
      }
    }
  }

  void loadImageAssets();

  return () => {
    cancelled = true;
  };
}, [projectId]);

  useEffect(() => {
    let cancelled = false;

    async function loadBehaviors() {
      setLoading(true);
      setError(null);
      setBehaviors([]);

      try {
        const data = await getObjectBehaviors(objectId);

        if (!cancelled) {
          setBehaviors(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load behaviors",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadBehaviors();

    return () => {
      cancelled = true;
    };
  }, [objectId]);

  async function addBehavior() {
    setBusy(true);
    setError(null);

    try {
      const created = await createSceneBehavior(sceneId, objectId);
      setBehaviors((previous) => [...previous, created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add behavior");
    } finally {
      setBusy(false);
    }
  }

async function saveBehavior(
  behaviorId: string,
  updates: {
    name?: string;
    enabled?: boolean;
    trigger_type?: BehaviorTriggerType;
    trigger_target_id?: string | null;
  },
) {
    setBusy(true);
    setError(null);

    try {
      const updated = await updateSceneBehavior(behaviorId, updates);

      setBehaviors((previous) =>
        previous.map((behavior) =>
          behavior.id === behaviorId ? updated : behavior,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save behavior");
    } finally {
      setBusy(false);
    }
  }

  async function removeBehavior(behaviorId: string) {
    if (!window.confirm("Delete this behavior?")) return;

    setBusy(true);
    setError(null);

    try {
      await deleteSceneBehavior(behaviorId);

      setBehaviors((previous) =>
        previous.filter((behavior) => behavior.id !== behaviorId),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete behavior");
    } finally {
      setBusy(false);
    }
  }

async function saveActions(
  behaviorId: string,
  actions: BehaviorAction[],
) {
  setBusy(true);
  setError(null);

  try {
    const updated = await updateBehaviorActions(
      behaviorId,
      actions,
    );

    setBehaviors((previous) =>
      previous.map((behavior) =>
        behavior.id === behaviorId ? updated : behavior,
      ),
    );
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Failed to save actions",
    );
  } finally {
    setBusy(false);
  }
}

async function addAction(behavior: SceneBehavior) {
  const newAction: BehaviorAction = {
    id: crypto.randomUUID(),
    type: "play_animation",
    targetObjectId: objectId,
    loopMode: "once",
    waitUntilComplete: false,
  };

  await saveActions(behavior.id, [
    ...behavior.actions,
    newAction,
  ]);
}

async function changeActionType(
  behavior: SceneBehavior,
  actionId: string,
  type: BehaviorActionType,
) {
  const updatedActions = behavior.actions.map((action) =>
    action.id === actionId
      ? {
          id: action.id,
          type,
          targetObjectId: objectId,
          waitUntilComplete: false,
        }
      : action,
  );

  await saveActions(behavior.id, updatedActions);
}

async function removeAction(
  behavior: SceneBehavior,
  actionId: string,
) {
  const updatedActions = behavior.actions.filter(
    (action) => action.id !== actionId,
  );

  await saveActions(behavior.id, updatedActions);
}

function getAnimationMaxFrame(
  targetObjectId: string,
  animationName: string,
): number | null {
  const clips =
    objectAnimationMetadata[targetObjectId] ?? [];

  const clip = clips.find(
    (item) => item.name === animationName,
  );

  if (!clip) return null;

  return Math.max(1, Math.ceil(clip.duration * 24));
}

async function updateAction(
  behavior: SceneBehavior,
  actionId: string,
  updates: Partial<BehaviorAction>,
) {
  const updatedActions = behavior.actions.map((action) => {
    if (action.id !== actionId) return action;

    const updated = { ...action, ...updates };

    if (updated.type !== "play_animation") {
      return updated;
    }

    const targetId = updated.targetObjectId ?? objectId;
    const clipName = updated.animationName ?? "";

    const maxFrame = getAnimationMaxFrame(
      targetId,
      clipName,
    );

    if (maxFrame !== null) {
      const start = Math.max(
        0,
        Math.min(
          Math.floor(updated.startFrame ?? 0),
          maxFrame - 1,
        ),
      );

      const end = Math.max(
        start + 1,
        Math.min(
          Math.floor(updated.endFrame ?? maxFrame),
          maxFrame,
        ),
      );

      updated.startFrame = start;
      updated.endFrame = end;
    }

    return updated;
  });

  await saveActions(behavior.id, updatedActions);
}

  return (
    <div className="mt-5 space-y-3 border-t border-gray-700 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Behaviors</h3>

        <button
          type="button"
          onClick={() => void addBehavior()}
          disabled={busy || loading}
          className="rounded bg-blue-600 px-3 py-1 text-xs text-white disabled:opacity-50"
        >
          + Add
        </button>
      </div>

      {loading && (
        <p className="text-xs text-gray-400">Loading behaviors...</p>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}

      {!loading && behaviors.length === 0 && (
        <p className="text-xs text-gray-400">No behaviors yet.</p>
      )}

      {behaviors.map((behavior) => (
        <div
          key={behavior.id}
          className="space-y-2 rounded border border-gray-700 p-3"
        >
          <input
            key={`${behavior.id}-${behavior.name}`}
            type="text"
            defaultValue={behavior.name}
            disabled={busy}
            onBlur={(event) => {
              const name = event.target.value.trim();

              if (name && name !== behavior.name) {
                void saveBehavior(behavior.id, { name });
              }
            }}
            className="w-full rounded border border-gray-600 bg-transparent px-2 py-1 text-xs"
          />

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={behavior.enabled}
                disabled={busy}
                onChange={(event) =>
                  void saveBehavior(behavior.id, {
                    enabled: event.target.checked,
                  })
                }
              />
              Enabled
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => void removeBehavior(behavior.id)}
              className="text-xs text-red-400 disabled:opacity-50"
            >
              Delete
            </button>
          </div>
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Trigger
  </label>

  <select
    value={behavior.trigger_type}
    disabled={busy}
 onChange={(event) => {
  const nextTrigger =
    event.target.value as BehaviorTriggerType;

  void saveBehavior(behavior.id, {
    trigger_type: nextTrigger,
    trigger_target_id:
      nextTrigger === "on_collision"
        ? behavior.trigger_target_id
        : null,
  });
}}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  >
    <option value="on_tap">
      On Tap
    </option>

    <option value="on_collision">
      On Collision
    </option>

    <option value="on_animation_complete">
      On Animation Complete
    </option>

    <option value="on_marker_found">
      On Marker Found
    </option>
    <option value="on_scene_start">
  On Scene Start
</option>
  </select>
</div>

{behavior.trigger_type === "on_collision" && (
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Collision Target
    </label>

    <select
      value={behavior.trigger_target_id ?? ""}
      disabled={busy}
      onChange={(event) =>
        void saveBehavior(behavior.id, {
          trigger_target_id: event.target.value || null,
        })
      }
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    >
      <option value="">
        Select target object
      </option>

      {(objects ?? [])
        .filter((object) => object.id !== objectId)
        .map((object) => (
          <option key={object.id} value={object.id}>
            {object.name}
          </option>
        ))}
    </select>

    <p className="text-xs text-gray-500">
      Behavior runs when this object collides with
      the selected target.
    </p>
  </div>
)}

{/* Action List */}
<div className="mt-4 space-y-2 border-t border-gray-700 pt-3">
  <div className="flex items-center justify-between">
    <h4 className="text-xs font-semibold">
      Actions
    </h4>

    <button
      type="button"
      disabled={busy}
      onClick={() => void addAction(behavior)}
      className="rounded bg-blue-600 px-2 py-1 text-xs text-white disabled:opacity-50"
    >
      + Add Action
    </button>
  </div>

  {(behavior.actions ?? []).length === 0 && (
    <p className="text-xs text-gray-500">
      No actions yet.
    </p>
  )}

  {(behavior.actions ?? []).map((action, index) => (
    <div
      key={action.id}
      className="space-y-2 rounded border border-gray-600 p-2"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">
          Action {index + 1}
        </span>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void removeAction(behavior, action.id)
          }
          className="text-xs text-red-400 disabled:opacity-50"
        >
          Delete
        </button>
      </div>

      <select
        value={action.type}
        disabled={busy}
        onChange={(event) =>
          void changeActionType(
            behavior,
            action.id,
            event.target.value as BehaviorActionType,
          )
        }
        className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
      >
        {ACTION_OPTIONS.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
         </select>
{/* Play Audio Settings */}
{action.type === "play_audio" && (
  <div className="space-y-3 border-t border-gray-700 pt-3">
    <div className="space-y-1">
      <label className="block text-xs text-gray-400">
        Audio Asset
      </label>

      <select
        value={action.assetId ?? ""}
        disabled={busy || audioLoading}
        onChange={(event) =>
          void updateAction(
            behavior,
            action.id,
            {
              assetId: event.target.value || undefined,
            },
          )
        }
        className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
      >
        <option value="">
          {audioLoading
            ? "Loading audio..."
            : "Select audio"}
        </option>

        {audioAssets.map((asset) => (
          <option
            key={asset.id}
            value={asset.id}
          >
            {asset.name}
          </option>
        ))}
      </select>

      {!audioLoading && audioAssets.length === 0 && (
        <p className="text-xs text-gray-500">
          No audio assets available. Upload an audio file
          from Project Assets first.
        </p>
      )}
    </div>
    {/* Audio Loop Mode */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Audio Loop Mode
  </label>

  <select
    value={action.audioLoopMode ?? "once"}
    disabled={busy}
    onChange={(event) =>
      void updateAction(
        behavior,
        action.id,
        {
          audioLoopMode: event.target.value as "once" | "loop",
          ...(event.target.value === "loop"
            ? { waitUntilComplete: false }
            : {}),
        },
      )
    }
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  >
    <option value="once">Play Once</option>
    <option value="loop">Loop</option>
  </select>
</div>

{/* Prevent Overlap — khusus Play Once */}
{(action.audioLoopMode ?? "once") === "once" && (
  <div className="space-y-1">
    <label className="flex items-center gap-2 text-xs text-gray-300">
      <input
        type="checkbox"
        checked={action.preventOverlap ?? false}
        disabled={busy}
        onChange={(event) =>
          void updateAction(
            behavior,
            action.id,
            {
              preventOverlap: event.target.checked,
            },
          )
        }
        className="h-4 w-4 accent-blue-500"
      />
      Prevent Overlap
    </label>

    <p className="text-xs text-gray-500">
      Prevent this audio from playing again while
      it is already playing.
    </p>
  </div>
)}

  {/* Wait Until Complete */}
<label className="flex items-center gap-2 text-xs text-gray-300">
  <input
    type="checkbox"
 checked={
  action.audioLoopMode === "loop"
    ? false
    : (action.waitUntilComplete ?? false)
}
disabled={busy || action.audioLoopMode === "loop"}
    onChange={(event) =>
      void updateAction(
        behavior,
        action.id,
        {
          waitUntilComplete: event.target.checked,
        },
      )
    }
    className="h-4 w-4 accent-blue-500"
  />

  Wait Until Complete
</label>

<p className="text-xs text-gray-500">
  Wait for the audio to finish before executing
  the next action.
</p>
  </div>
  
)}
{/* Show Modal Settings */}
{action.type === "show_modal" && (
  <div className="space-y-3 border-t border-gray-700 pt-3">

    {/* Modal Title */}
    <div className="space-y-1">
      <label className="block text-xs text-gray-400">
        Modal Title
      </label>

     <input
  type="text"
  value={
    modalDrafts[action.id]?.title ??
    action.title ??
    ""
  }
  placeholder="Enter modal title"
  onChange={(event) => {
    const value = event.target.value;

  setModalDrafts((previous) => ({
    ...previous,
    [action.id]: {
      title: value,
      description:
        previous[action.id]?.description ??
        action.description ??
        "",
      modalImageAssetId:
        previous[action.id]?.modalImageAssetId ??
        action.modalImageAssetId,
    },
    }));
    }}
  className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
/>
    </div>

    {/* Modal Description */}
    <div className="space-y-1">
      <label className="block text-xs text-gray-400">
        Description
      </label>

     <textarea
  value={
    modalDrafts[action.id]?.description ??
    action.description ??
    ""
  }
  placeholder="Enter modal description..."
  rows={4}
  onChange={(event) => {
    const value = event.target.value;

  setModalDrafts((previous) => ({
  ...previous,
  [action.id]: {
    title:
      previous[action.id]?.title ??
      action.title ??
      "",
    description: value,
    modalImageAssetId:
      previous[action.id]?.modalImageAssetId ??
      action.modalImageAssetId,
  },
}));
  }}
  className="w-full resize-y rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
/>
    </div>

    {/* Modal Image */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Modal Image (Optional)
  </label>

  <select
    value={
      modalDrafts[action.id]?.modalImageAssetId ??
      action.modalImageAssetId ??
      ""
    }
    disabled={busy || imageLoading}
    onChange={(event) => {
      const imageId = event.target.value;

      setModalDrafts((previous) => ({
        ...previous,
        [action.id]: {
          title:
            previous[action.id]?.title ??
            action.title ??
            "",
          description:
            previous[action.id]?.description ??
            action.description ??
            "",
          modalImageAssetId: imageId,
        },
      }));
    }}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  >
    <option value="">
      {imageLoading ? "Loading images..." : "No Image"}
    </option>

    {imageAssets.map((asset) => (
      <option key={asset.id} value={asset.id}>
        {asset.name}
      </option>
    ))}
  </select>

  {!imageLoading && imageAssets.length === 0 && (
    <p className="text-xs text-gray-500">
      No image assets available. Upload an image
      from Project Assets first.
    </p>
  )}
</div>

    {/* Save Modal */}
    <button
      type="button"
      disabled={busy || !modalDrafts[action.id]}
      onClick={async () => {
        const draft = modalDrafts[action.id];

        if (!draft) return;

      await updateAction(
  behavior,
  action.id,
  {
    title: draft.title,
    description: draft.description,
    modalImageAssetId:
      draft.modalImageAssetId || undefined,
  },
);
      }}
      className="w-full rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? "Saving..." : "Save Modal"}
    </button>

  </div>
)}

{action.type === "set_variable" && (
  <div className="space-y-2 rounded-md border p-3">
    <label className="block space-y-1">
      <span className="text-xs font-medium">
        Operation
      </span>

      <select
        className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
        value={action.variableOperation ?? "set"}
        disabled={busy}
        onChange={(event) => {
          void updateAction(behavior, action.id, {
            variableOperation: event.target.value as
              | "set"
              | "add"
              | "subtract",
          });
        }}
      >
        {VARIABLE_OPERATION_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>

{/* Variable Name */}
<label className="block space-y-1">
  <span className="text-xs font-medium">
    Variable Name
  </span>

  <input
    type="text"
    placeholder="Contoh: trashCount"
    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
    disabled={busy}
    value={
      variableDrafts[action.id]?.name ??
      action.variableName ??
      ""
    }
    onChange={(event) => {
      const name = event.target.value;

      setVariableDrafts((previous) => ({
        ...previous,
        [action.id]: {
          name,
          value:
            previous[action.id]?.value ??
            String(action.variableValue ?? 0),
        },
      }));
    }}
  />
</label>


{/* Variable Value */}
<label className="block space-y-1">
  <span className="text-xs font-medium">
    Value
  </span>

  <input
    type="number"
    step="any"
    placeholder="Contoh: 1"
    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
    disabled={busy}
    value={
      variableDrafts[action.id]?.value ??
      String(action.variableValue ?? 0)
    }
    onChange={(event) => {
      const value = event.target.value;

      setVariableDrafts((previous) => ({
        ...previous,
        [action.id]: {
          name:
            previous[action.id]?.name ??
            action.variableName ??
            "",
          value,
        },
      }));
    }}
  />
</label>

{/* Save Variable */}
<button
  type="button"
  disabled={busy}
  className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
  onClick={async () => {
    const draft = variableDrafts[action.id];

    const name = (
      draft?.name ??
      action.variableName ??
      ""
    ).trim();

    const valueText =
      draft?.value ??
      String(action.variableValue ?? 0);

    const value = Number(valueText);

    if (!name) {
      alert("Variable Name tidak boleh kosong.");
      return;
    }

    if (
      valueText.trim() === "" ||
      !Number.isFinite(value)
    ) {
      alert("Variable Value harus berupa angka yang valid.");
      return;
    }

    await updateAction(behavior, action.id, {
      variableName: name,
      variableValue: value,
    });
  }}
>
    Save Variable
</button>

  </div>
)}

{/* Target Object untuk Show / Hide */}
{(action.type === "show_object" ||
  action.type === "hide_object" ||
  action.type === "spawn_object" ||
  action.type === "despawn_object") && (
  <div className="space-y-3  border-gray-700 pt-3">

{/* Target Mode untuk Show / Hide Object */}
{(action.type === "show_object" ||
  action.type === "hide_object") && (
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Target Mode
    </label>

    <select
      value={action.targetMode ?? "scene_object"}
      disabled={busy}
      onChange={(event) =>
        void updateAction(
          behavior,
          action.id,
          {
            targetMode: event.target.value as
              | "scene_object"
              | "spawn_instance",
          },
        )
      }
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    >
      <option value="scene_object">
        Scene Object (Original)
      </option>

      <option value="spawn_instance">
        Spawn Instance
      </option>
    </select>

<p className="text-xs text-gray-500">
  {(action.targetMode ?? "scene_object") ===
  "scene_object"
    ? action.type === "show_object"
      ? "Show the original object in the scene."
      : "Hide the original object in the scene."
    : action.type === "show_object"
      ? "Show spawned objects from the selected source object."
      : "Hide spawned objects from the selected source object."}
</p>
  </div>
)}

    <div className="space-y-1">
      <label className="block text-xs text-gray-400">
        Target Object
      </label>

      <select
        value={action.targetObjectId ?? objectId}
        disabled={busy}
       onChange={(event) =>
  void updateAction(
    behavior,
    action.id,
    {
      targetObjectId: event.target.value,

      ...(action.type === "spawn_object"
        ? {
            spawnAnimationName: "",
            spawnStartFrame: 0,
            spawnEndFrame: undefined,
          }
        : {}),
    },
  )
}
        className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
      >
        {objects.map((object) => (
          <option
            key={object.id}
            value={object.id}
          >
            {object.name}
          </option>
        ))}
      </select>
    </div>

{action.type === "spawn_object" && (
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Spawn Offset X
    </label>
<input
  type="number"
  step="0.1"
value={
  spawnOffsetDrafts[action.id]?.x ??
  String(action.spawnOffsetX ?? 0)
}
  disabled={busy}
  onChange={(event) => {
    const value = event.target.value;

setSpawnOffsetDrafts((previous) => ({
  ...previous,
  [action.id]: {
    ...previous[action.id],
    x: value,
  },
}));
  }}
  className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
/>

{/* Spawn Offset Y */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Spawn Offset Y
  </label>

  <input
    type="number"
    step="0.1"
    value={
      spawnOffsetDrafts[action.id]?.y ??
      String(action.spawnOffsetY ?? 0)
    }
    disabled={busy}
    onChange={(event) => {
      const value = event.target.value;

      setSpawnOffsetDrafts((previous) => ({
        ...previous,
        [action.id]: {
          ...previous[action.id],
          y: value,
        },
      }));
    }}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  />
</div>

{/* Spawn Offset Z */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Spawn Offset Z
  </label>

  <input
    type="number"
    step="0.1"
    value={
      spawnOffsetDrafts[action.id]?.z ??
      String(action.spawnOffsetZ ?? 0)
    }
    disabled={busy}
    onChange={(event) => {
      const value = event.target.value;

      setSpawnOffsetDrafts((previous) => ({
        ...previous,
        [action.id]: {
          ...previous[action.id],
          z: value,
        },
      }));
    }}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  />
</div>

<button
  type="button"
  disabled={busy}
onClick={async () => {
  const offsetDraft = spawnOffsetDrafts[action.id];
  const rotationDraft = spawnRotationDrafts[action.id];
  const scaleDraft = spawnScaleDrafts[action.id];

  // Spawn Position Offset
  const xText =
    offsetDraft?.x ?? String(action.spawnOffsetX ?? 0);

  const yText =
    offsetDraft?.y ?? String(action.spawnOffsetY ?? 0);

  const zText =
    offsetDraft?.z ?? String(action.spawnOffsetZ ?? 0);

  // Spawn Rotation (Degrees)
  const rotationXText =
    rotationDraft?.x ?? String(action.spawnRotationX ?? 0);

  const rotationYText =
    rotationDraft?.y ?? String(action.spawnRotationY ?? 0);

  const rotationZText =
    rotationDraft?.z ?? String(action.spawnRotationZ ?? 0);

  // Spawn Scale (Multiplier)
  const scaleXText =
    scaleDraft?.x ?? String(action.spawnScaleX ?? 1);

  const scaleYText =
    scaleDraft?.y ?? String(action.spawnScaleY ?? 1);

  const scaleZText =
    scaleDraft?.z ?? String(action.spawnScaleZ ?? 1);

  // Validasi semua input.
  const values = [
    xText,
    yText,
    zText,
    rotationXText,
    rotationYText,
    rotationZText,
    scaleXText,
    scaleYText,
    scaleZText,
  ];

  if (
    values.some(
      (text) =>
        text.trim() === "" ||
        !Number.isFinite(Number(text))
    )
  ) {
    alert(
      "Spawn Offset, Rotation, dan Scale harus berupa angka yang valid.",
    );
    return;
  }

  // Simpan seluruh konfigurasi Spawn sekaligus.
  await updateAction(behavior, action.id, {
    spawnOffsetX: Number(xText),
    spawnOffsetY: Number(yText),
    spawnOffsetZ: Number(zText),

    spawnRotationX: Number(rotationXText),
    spawnRotationY: Number(rotationYText),
    spawnRotationZ: Number(rotationZText),

    spawnScaleX: Number(scaleXText),
    spawnScaleY: Number(scaleYText),
    spawnScaleZ: Number(scaleZText),
  });
}}
  className="w-full rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
>
  {busy ? "Saving..." : "Save Spawn"}
</button>
{/* Spawn Rotation Settings */}
<div className="space-y-3 border-t border-gray-700 pt-3">
  <p className="text-xs font-semibold text-gray-300">
    Spawn Rotation (Degrees)
  </p>

  {/* Rotation X */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Rotation X
    </label>

    <input
      type="number"
      step="1"
      value={
        spawnRotationDrafts[action.id]?.x ??
        String(action.spawnRotationX ?? 0)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnRotationDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            x: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>

  {/* Rotation Y */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Rotation Y
    </label>

    <input
      type="number"
      step="1"
      value={
        spawnRotationDrafts[action.id]?.y ??
        String(action.spawnRotationY ?? 0)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnRotationDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            y: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>

  {/* Rotation Z */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Rotation Z
    </label>

    <input
      type="number"
      step="1"
      value={
        spawnRotationDrafts[action.id]?.z ??
        String(action.spawnRotationZ ?? 0)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnRotationDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            z: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>
</div>
  
  {/* Spawn Scale Settings */}
<div className="space-y-3 border-t border-gray-700 pt-3">
  <p className="text-xs font-semibold text-gray-300">
    Spawn Scale (Multiplier)
  </p>

  {/* Scale X */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Scale X
    </label>

    <input
      type="number"
      step="0.1"
      value={
        spawnScaleDrafts[action.id]?.x ??
        String(action.spawnScaleX ?? 1)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnScaleDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            x: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>

  {/* Scale Y */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Scale Y
    </label>

    <input
      type="number"
      step="0.1"
      value={
        spawnScaleDrafts[action.id]?.y ??
        String(action.spawnScaleY ?? 1)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnScaleDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            y: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>

  {/* Scale Z */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Scale Z
    </label>

    <input
      type="number"
      step="0.1"
      value={
        spawnScaleDrafts[action.id]?.z ??
        String(action.spawnScaleZ ?? 1)
      }
      disabled={busy}
      onChange={(event) => {
        const value = event.target.value;

        setSpawnScaleDrafts((previous) => ({
          ...previous,
          [action.id]: {
            ...previous[action.id],
            z: value,
          },
        }));
      }}
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    />
  </div>
</div>
  
{/* Spawn Animation Settings */}
<div className="space-y-3 border-t border-gray-700 pt-3">
  <p className="text-xs font-semibold text-gray-300">
    Spawn Animation Settings
  </p>

  <p className="text-xs text-gray-500">
    Configure animation playback for spawned objects.
  </p>

  {/* Spawn Animation Clip */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Animation Clip
    </label>

    <select
      value={action.spawnAnimationName ?? ""}
      disabled={busy}
      onChange={(event) =>
        void updateAction(
          behavior,
          action.id,
          {
            spawnAnimationName: event.target.value,
            spawnStartFrame: 0,
            spawnEndFrame: undefined,
          },
        )
      }
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    >
      <option value="">
        Select animation
      </option>

      {(objectAnimationNames[
        action.targetObjectId ?? objectId
      ] ?? []).map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>

    {(objectAnimationNames[
      action.targetObjectId ?? objectId
    ] ?? []).length === 0 && (
      <p className="text-xs text-gray-500">
        No animations available for this object.
      </p>
    )}
  </div>

  {/* Spawn Playback Mode */}
  <div className="space-y-1">
    <label className="block text-xs text-gray-400">
      Playback Mode
    </label>

    <select
      value={action.spawnLoopMode ?? "loop"}
      disabled={busy}
      onChange={(event) =>
        void updateAction(
          behavior,
          action.id,
          {
            spawnLoopMode: event.target.value as "loop" | "once",
            ...(event.target.value === "loop"
              ? { waitUntilComplete: false }
              : {}),
          },
        )
      }
      className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
    >
      <option value="loop">Loop</option>
      <option value="once">Play Once</option>
    </select>
  </div>
  {/* Spawn Wait Until Complete */}
<label className="flex items-center gap-2 text-xs text-gray-300">
  <input
    type="checkbox"
    checked={
      action.spawnLoopMode === "loop"
        ? false
        : (action.waitUntilComplete ?? false)
    }
    disabled={
      busy || action.spawnLoopMode === "loop"
    }
    onChange={(event) =>
      void updateAction(
        behavior,
        action.id,
        {
          waitUntilComplete: event.target.checked,
        },
      )
    }
    className="h-4 w-4 accent-blue-500"
  />

  Wait Until Complete
</label>

<p className="text-xs text-gray-500">
  Wait for the spawned object's animation to finish
  before executing the next action.
</p>
</div>

{/* Spawn Start Frame */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Start Frame
  </label>

  <input
    type="number"
    min={0}
    step={1}
    value={
      spawnAnimationFrameDrafts[action.id]?.start ??
      String(action.spawnStartFrame ?? 0)
    }
    disabled={busy}
    onChange={(event) => {
      const value = event.target.value;

      setSpawnAnimationFrameDrafts((previous) => ({
        ...previous,
        [action.id]: {
          ...previous[action.id],
          start: value,
        },
      }));
    }}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  />
</div>

{/* Spawn End Frame */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    End Frame
  </label>

  <input
    type="number"
    min={1}
    step={1}
    value={
      spawnAnimationFrameDrafts[action.id]?.end ??
      String(
        action.spawnEndFrame ??
        getAnimationMaxFrame(
          action.targetObjectId ?? objectId,
          action.spawnAnimationName ?? "",
        ) ??
        ""
      )
    }
    disabled={busy}
    onChange={(event) => {
      const value = event.target.value;

      setSpawnAnimationFrameDrafts((previous) => ({
        ...previous,
        [action.id]: {
          ...previous[action.id],
          end: value,
        },
      }));
    }}
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  />

  {(() => {
    const maxFrame = getAnimationMaxFrame(
      action.targetObjectId ?? objectId,
      action.spawnAnimationName ?? "",
    );

    return (
      <p className="text-xs text-gray-500">
        {maxFrame !== null
          ? `Maximum frame: ${maxFrame}`
          : "Select a valid animation clip first."}
      </p>
    );
  })()}
</div>

{/* Save Spawn Animation Frames */}
<button
  type="button"
  disabled={busy || !action.spawnAnimationName}
  onClick={async () => {
    const draft = spawnAnimationFrameDrafts[action.id];

    const maxFrame = getAnimationMaxFrame(
      action.targetObjectId ?? objectId,
      action.spawnAnimationName ?? "",
    );

    const startText =
      draft?.start ??
      String(action.spawnStartFrame ?? 0);

    const endText =
      draft?.end ??
      String(action.spawnEndFrame ?? maxFrame ?? "");

    const start = Number(startText);
    const end = Number(endText);

    if (
      maxFrame === null ||
      startText.trim() === "" ||
      endText.trim() === "" ||
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      end > maxFrame
    ) {
      alert(
        "Frame tidak valid. Gunakan bilangan bulat dengan 0 <= Start Frame < End Frame <= Maximum Frame.",
      );
      return;
    }

    await updateAction(behavior, action.id, {
      spawnStartFrame: start,
      spawnEndFrame: end,
    });

    setSpawnAnimationFrameDrafts((previous) => {
      const next = { ...previous };
      delete next[action.id];
      return next;
    });
  }}
  className="w-full rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
>
  {busy ? "Saving..." : "Save Spawn Animation"}
</button>

  </div>
)}

  </div>
)}

{/* Scroll Texture Settings */}
{action.type === "scroll_texture" && (
  <div className="mt-3 space-y-3 rounded-lg border border-white/10 p-3">
    <div>
      <label className="mb-1 block text-xs text-gray-400">
        Target Object
      </label>
      <select
        value={action.targetObjectId ?? objectId}
        onChange={(e) =>
          updateAction(behavior, action.id, {
          targetObjectId: e.target.value,
        })
        }
        className="w-full rounded border border-white/10 bg-gray-800 p-2 text-sm"
      >
        {objects.map((obj) => (
          <option key={obj.id} value={obj.id}>
            {obj.name}
          </option>
        ))}
      </select>
    </div>

    <div>
      <label className="mb-1 block text-xs text-gray-400">
        Scroll Axis
      </label>
      <select
        value={action.textureScrollAxis ?? "x"}
        onChange={(e) =>
        updateAction(behavior, action.id, {
          textureScrollAxis: e.target.value as "x" | "y",
        })
        }
        className="w-full rounded border border-white/10 bg-gray-800 p-2 text-sm"
      >
        <option value="x">X Axis</option>
        <option value="y">Y Axis</option>
      </select>
    </div>

    <div>
      <label className="mb-1 block text-xs text-gray-400">
        Scroll Speed
      </label>
      <input
        key={`${action.id}-${action.textureScrollSpeed ?? 0.2}`}
        type="number"
        step="0.1"
        defaultValue={action.textureScrollSpeed ?? 0.2}
        onBlur={(e) => {
          const value = Number(e.target.value);

          if (Number.isFinite(value)) {
          updateAction(behavior, action.id, {
            textureScrollSpeed: value,
          })
          }
        }}
        className="w-full rounded border border-white/10 bg-gray-800 p-2 text-sm"
      />
      <p className="mt-1 text-xs text-gray-500">
        Nilai negatif membalik arah scrolling.
      </p>
    </div>
  </div>
)}

{action.type === "play_animation" && (
        <div className="space-y-3 border-t border-gray-700 pt-3">

          {/* Target Object */}
          <div className="space-y-1">
            <label className="block text-xs text-gray-400">
              Target Object
            </label>

            <select
              value={action.targetObjectId ?? objectId}
              disabled={busy}
             onChange={(event) =>
              void updateAction(
                behavior,
                action.id,
                {
                  targetObjectId: event.target.value,
                  animationName: "",
                  startFrame: 0,
                  endFrame: undefined,
                },
              )
            }
              className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
            >
              {objects.map((object) => (
                <option key={object.id} value={object.id}>
                  {object.name}
                </option>
              ))}
            </select>
          </div>

       {/* Animation Clip */}
<div className="space-y-1">
  <label className="block text-xs text-gray-400">
    Animation Clip
  </label>

          <select
            value={action.animationName ?? ""}
            disabled={busy}
          onChange={(event) =>
          void updateAction(behavior, action.id, {
            animationName: event.target.value,
            startFrame: 0,
            endFrame: undefined,
          })
        }
    className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
  >
    <option value="">
      Select animation
    </option>

    {(objectAnimationNames[
      action.targetObjectId ?? objectId
    ] ?? []).map((name) => (
      <option key={name} value={name}>
        {name}
      </option>
    ))}
  </select>

  {(objectAnimationNames[
    action.targetObjectId ?? objectId
  ] ?? []).length === 0 && (
    <p className="text-xs text-gray-500">
      No animations available for this object.
    </p>
  )}
</div>

          {/* Start Frame */}
          <div className="space-y-1">
            <label className="block text-xs text-gray-400">
              Start Frame
            </label>

            <input
              type="number"
              min={0}
             key={`${action.id}-start-${action.startFrame ?? 0}`}
            defaultValue={action.startFrame ?? 0}
              disabled={busy}
              onBlur={(event) =>
                void updateAction(
                  behavior,
                  action.id,
                  {
                    startFrame: Math.max(
                      0,
                      Number(event.target.value) || 0,
                    ),
                  },
                )
              }
              className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
            />
          </div>

          {/* End Frame */}
          <div className="space-y-1">
            <label className="block text-xs text-gray-400">
              End Frame
            </label>

            <input
              type="number"
              min={1}
            key={`${action.id}-end-${action.endFrame ?? getAnimationMaxFrame(
            action.targetObjectId ?? objectId,
            action.animationName ?? "",
          ) ?? ""}`}
          defaultValue={
            action.endFrame ??
            getAnimationMaxFrame(
              action.targetObjectId ?? objectId,
              action.animationName ?? "",
            ) ??
            ""
          }
              disabled={busy}
              onBlur={(event) =>
                void updateAction(
                  behavior,
                  action.id,
                  {
                    endFrame: Math.max(
                      1,
                      Number(event.target.value) || 1,
                    ),
                  },
                )
              }
              className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
            />
            {(() => {
              const maxFrame = getAnimationMaxFrame(
                action.targetObjectId ?? objectId,
                action.animationName ?? "",
              );

              return (
                <p className="text-xs text-gray-500">
                  {maxFrame !== null
                    ? `Maximum frame: ${maxFrame}`
                    : "Select a valid animation clip first."}
                </p>
              );
            })()}
          </div>

          {/* Playback Mode */}
          <div className="space-y-1">
            <label className="block text-xs text-gray-400">
              Playback Mode
            </label>

            <select
              value={action.loopMode ?? "once"}
              disabled={busy}
              onChange={(event) =>
                void updateAction(
                  behavior,
                  action.id,
                  {
                    loopMode:
                      event.target.value as "loop" | "once",
                  },
                )
              }
              className="w-full rounded border border-gray-600 bg-transparent px-2 py-2 text-xs"
            >
              <option value="once">Play Once</option>
              <option value="loop">Loop</option>
            </select>
          </div>

          {/* Wait Until Complete */}
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={action.waitUntilComplete ?? false}
              disabled={busy}
              onChange={(event) =>
                void updateAction(
                  behavior,
                  action.id,
                  {
                    waitUntilComplete: event.target.checked,
                  },
                )
              }
            />
            Wait Until Complete
          </label>
        </div>
      )}
    </div>
  ))}
</div>

        </div>
      ))}
    </div>
  );
}
