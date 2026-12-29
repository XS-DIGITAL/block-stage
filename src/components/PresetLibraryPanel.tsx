import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Plus, Search, Trash2 } from 'lucide-react';
import { PresetCategory, StudioPreset } from '../types/studio';

interface PresetLibraryPanelProps {
  presets: StudioPreset[];
  onSpawnPresetToScene: (preset: StudioPreset) => void;
  onSaveCurrentSceneAsPreset: (name: string) => void;
  onSaveSelectedActorAsPreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
  hasSelectedActor: boolean;
}

const CATEGORIES: { id: 'all' | PresetCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'character', label: 'Chars' },
  { id: 'monster', label: 'Monsters' },
  { id: 'vehicle', label: 'Vehicles' },
  { id: 'prop', label: 'Props' },
  { id: 'location', label: 'Stages' },
  { id: 'lighting', label: 'Lights' },
  { id: 'camera', label: 'Cams' },
  { id: 'scene', label: 'Scenes' },
];

export const PresetLibraryPanel: React.FC<PresetLibraryPanelProps> = ({
  presets,
  onSpawnPresetToScene,
  onSaveCurrentSceneAsPreset,
  onSaveSelectedActorAsPreset,
  onDeletePreset,
  hasSelectedActor,
}) => {
  const [filter, setFilter] = useState<'all' | PresetCategory>('all');
  const [search, setSearch] = useState('');
  const [newPresetName, setNewPresetName] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presets.filter((p) => {
      if (filter !== 'all' && p.category !== filter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [presets, filter, search]);

  const handleSaveActor = () => {
    const name = newPresetName.trim() || `Character ${presets.length + 1}`;
    onSaveSelectedActorAsPreset(name);
    setNewPresetName('');
  };

  const handleSaveScene = () => {
    const name = newPresetName.trim() || `Scene ${presets.length + 1}`;
    onSaveCurrentSceneAsPreset(name);
    setNewPresetName('');
  };

  return (
    <div className="flex flex-col h-full bg-[#11141B] border-r border-white/[0.08]">
      {/* Compact Save Bar */}
      <div className="p-2.5 border-b border-white/[0.08] bg-[#151922] space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="Save preset name..."
            className="flex-1 min-w-0 rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
          <button
            type="button"
            onClick={handleSaveActor}
            disabled={!hasSelectedActor}
            title="Save selected actor"
            className="px-2 py-1 rounded bg-[#1E2330] hover:bg-[#262C3B] disabled:opacity-40 text-[11px] text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5 inline mr-1" />
            Actor
          </button>
          <button
            type="button"
            onClick={handleSaveScene}
            title="Save current scene"
            className="px-2 py-1 rounded bg-[#1E2330] hover:bg-[#262C3B] text-[11px] text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Scene
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter..."
            className="w-full rounded bg-[#0B0D11] border border-white/[0.08] pl-7 pr-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === cat.id
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#191D26] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact 2-Column Visual Preset Grid */}
      <div className="flex-1 overflow-y-auto p-2.5">
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((preset) => {
            const swatch =
              preset.character?.torsoColor ||
              preset.monster?.eyeColor ||
              preset.vehicle?.primaryColor ||
              preset.prop?.primaryColor ||
              preset.location?.wallColor ||
              preset.lighting?.keyColor ||
              '#64748b';

            return (
              <div
                key={preset.id}
                onClick={() => onSpawnPresetToScene(preset)}
                className="group relative rounded-md p-2 bg-[#161A23] border border-white/[0.07] hover:border-rose-500/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0"
                    style={{ backgroundColor: swatch }}
                  />
                  <div className="flex items-center gap-0.5">
                    {!preset.builtIn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePreset(preset.id);
                        }}
                        aria-label={`Delete ${preset.name}`}
                        className="p-0.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    <Plus className="w-3.5 h-3.5 text-zinc-400 group-hover:text-rose-400" />
                  </div>
                </div>
                <p className="text-[11px] font-medium text-zinc-100 truncate">
                  {preset.name}
                </p>
                <p className="text-[10px] text-zinc-500 capitalize truncate">
                  {preset.category}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
