import { ChangeEvent, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  ALL_SAVE_SLOTS,
  buildExportFilename,
  CareerSaveMetadata,
  CareerSavePayload,
  formatSavedTimestamp,
  getDefaultSlotLabel,
  MANUAL_SAVE_SLOTS,
  ManualSaveSlotId,
  SaveSlotId,
  validateAndParseSavePayload,
} from '../game/careerStorage';

interface SaveLoadSlotsPanelProps {
  slots: Record<SaveSlotId, CareerSavePayload | null>;
  canSaveCurrentCareer: boolean;
  currentClubSummary?: {
    clubName: string;
    seasonLabel: string;
    weekNumber: number;
    totalWeeks: number;
    leagueRank: number;
    leaguePoints: number;
  };
  onSaveToSlot: (
    slotId: SaveSlotId,
    customLabel?: string
  ) => { ok: boolean; message: string };
  onLoadPayload: (payload: CareerSavePayload, sourceSlotId?: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onImportPayloadToSlot: (
    slotId: ManualSaveSlotId,
    payload: CareerSavePayload
  ) => { ok: boolean; message: string };
  compact?: boolean;
}

export function triggerDownloadSaveJson(payload: CareerSavePayload): void {
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildExportFilename(payload);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SaveLoadSlotsPanel({
  slots,
  canSaveCurrentCareer,
  currentClubSummary,
  onSaveToSlot,
  onLoadPayload,
  onDeleteSlot,
  onImportPayloadToSlot,
  compact = false,
}: SaveLoadSlotsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [slotLabels, setSlotLabels] = useState<Partial<Record<ManualSaveSlotId, string>>>(
    {}
  );
  const [confirmAction, setConfirmAction] = useState<{
    type: 'OVERWRITE' | 'DELETE';
    slotId: SaveSlotId;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [importedPreview, setImportedPreview] = useState<CareerSavePayload | null>(
    null
  );

  const showStatus = (kind: 'success' | 'error', text: string) => {
    setStatusNotice({ kind, text });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = validateAndParseSavePayload(content);
      if (!parsed.ok) {
        soundEngine.playUiClick(0.8);
        setImportedPreview(null);
        showStatus('error', parsed.error);
        return;
      }
      soundEngine.playUiClick(1.1);
      setImportedPreview(parsed.data);
      showStatus(
        'success',
        `File valid: ${parsed.data.metadata.clubName} (${parsed.data.metadata.seasonLabel}, Pkn ${parsed.data.metadata.weekNumber}). Pilih muat langsung atau simpan ke slot.`
      );
    };
    reader.onerror = () => {
      showStatus('error', 'Gagal membaca file dari perangkat Anda.');
    };
    reader.readAsText(file);
  };

  const handleSaveSlotClick = (slotId: SaveSlotId) => {
    const existing = slots[slotId];
    if (existing && slotId !== 'autosave' && confirmAction?.slotId !== slotId) {
      soundEngine.playUiClick();
      setConfirmAction({ type: 'OVERWRITE', slotId });
      return;
    }
    const label =
      slotId !== 'autosave'
        ? slotLabels[slotId] ?? existing?.metadata.label
        : undefined;
    const res = onSaveToSlot(slotId, label);
    setConfirmAction(null);
    soundEngine.playUiClick(res.ok ? 1.2 : 0.8);
    showStatus(res.ok ? 'success' : 'error', res.message);
  };

  const renderSlotMetaText = (meta: CareerSaveMetadata) => (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
      <span className="text-slate-200 font-semibold">{meta.clubName}</span>
      <span aria-hidden="true">·</span>
      <span>Musim {meta.seasonLabel}</span>
      <span aria-hidden="true">·</span>
      <span className="text-emerald-400">
        Pkn {meta.weekNumber}/{meta.totalWeeks}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        #{meta.leagueRank} ({meta.leaguePoints} Pts)
      </span>
      <span aria-hidden="true">·</span>
      <span>Pelatih {meta.managerName}</span>
      <span aria-hidden="true">·</span>
      <span className="text-slate-500">
        {formatSavedTimestamp(meta.savedAt)}
      </span>
    </div>
  );

  return (
    <div className="space-y-3" data-testid="save-load-slots-panel">
      {/* Current Career Context + JSON Import Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#060C17] border border-white/[0.07] rounded-xl p-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">
            {canSaveCurrentCareer && currentClubSummary
              ? `Karier Aktif: ${currentClubSummary.clubName}`
              : 'Kelola Slot Simpanan & File Cadangan'}
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
            {canSaveCurrentCareer && currentClubSummary
              ? `Musim ${currentClubSummary.seasonLabel} · Pekan ${currentClubSummary.weekNumber}/${currentClubSummary.totalWeeks} · Peringkat #${currentClubSummary.leagueRank} (${currentClubSummary.leaguePoints} Pts)`
              : 'Muat Auto-Save, salah satu dari 3 Slot Save, atau impor file .json'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            data-testid="save-import-file-input"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            data-testid="btn-import-save-json"
            onClick={() => {
              soundEngine.playUiClick();
              fileInputRef.current?.click();
            }}
            className="px-3.5 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            Import .JSON
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusNotice && (
        <div
          role="status"
          data-testid="save-load-status-banner"
          className={`rounded-xl px-3.5 py-2.5 text-xs font-mono border ${
            statusNotice.kind === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
              : 'bg-rose-500/12 border-rose-500/35 text-rose-300'
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Imported JSON Preview Bar */}
      {importedPreview && (
        <div
          data-testid="imported-save-preview"
          className="bg-[#081223] border border-sky-400/40 rounded-xl p-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-sky-300">
                Pratinjau File Impor Siap Dimuat
              </div>
              {renderSlotMetaText(importedPreview.metadata)}
            </div>
            <button
              type="button"
              onClick={() => setImportedPreview(null)}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
            >
              Batal
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="btn-load-imported-now"
              onClick={() => {
                soundEngine.playUiClick(1.2);
                onLoadPayload(importedPreview);
                setImportedPreview(null);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Muat Langsung ke Permainan
            </button>
            {MANUAL_SAVE_SLOTS.map((mSlot, idx) => (
              <button
                key={mSlot}
                type="button"
                data-testid={`btn-store-imported-${mSlot}`}
                onClick={() => {
                  const res = onImportPayloadToSlot(mSlot, importedPreview);
                  soundEngine.playUiClick(res.ok ? 1.1 : 0.8);
                  showStatus(res.ok ? 'success' : 'error', res.message);
                  if (res.ok) setImportedPreview(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-200 text-xs font-medium cursor-pointer"
              >
                Simpan ke Slot {idx + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Slot Cards Grid: Auto-Save + 3 Manual Slots */}
      <div
        className={`grid grid-cols-1 ${
          compact ? 'gap-2.5' : 'md:grid-cols-2 gap-3'
        }`}
      >
        {ALL_SAVE_SLOTS.map((slotId) => {
          const payload = slots[slotId];
          const isAuto = slotId === 'autosave';
          const isConfirmOverwrite =
            confirmAction?.type === 'OVERWRITE' && confirmAction.slotId === slotId;
          const isConfirmDelete =
            confirmAction?.type === 'DELETE' && confirmAction.slotId === slotId;

          const inputLabelValue = !isAuto
            ? slotLabels[slotId] ?? payload?.metadata.label ?? getDefaultSlotLabel(slotId)
            : getDefaultSlotLabel(slotId);

          return (
            <div
              key={slotId}
              data-testid={`save-slot-card-${slotId}`}
              className="bg-[#060C17] border border-white/[0.08] rounded-xl p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {payload && (
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${payload.metadata.primaryColor} 50%, ${payload.metadata.secondaryColor} 50%)`,
                        }}
                      />
                    )}
                    {isAuto || !canSaveCurrentCareer ? (
                      <h4 className="font-display text-sm font-bold text-white truncate">
                        {payload?.metadata.label || getDefaultSlotLabel(slotId)}
                      </h4>
                    ) : (
                      <input
                        type="text"
                        aria-label={`Nama ${getDefaultSlotLabel(slotId)}`}
                        data-testid={`input-slot-label-${slotId}`}
                        value={inputLabelValue}
                        onChange={(e) =>
                          setSlotLabels((prev) => ({
                            ...prev,
                            [slotId]: e.target.value,
                          }))
                        }
                        maxLength={32}
                        className="w-full max-w-[210px] bg-[#0A1324] border border-white/10 focus:border-emerald-400/60 rounded-md px-2 py-1 text-xs font-semibold text-white outline-none"
                      />
                    )}
                  </div>

                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {isAuto ? 'Otomatis' : slotId.replace('_', ' ').toUpperCase()}
                  </span>
                </div>

                {payload ? (
                  renderSlotMetaText(payload.metadata)
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Slot kosong — belum ada data karier tersimpan.
                  </p>
                )}
              </div>

              {/* Action Row */}
              {isConfirmOverwrite ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-[11px] text-amber-300 font-medium">
                    Timpa karier lama di slot ini?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`confirm-overwrite-${slotId}`}
                      onClick={() => handleSaveSlotClick(slotId)}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Ya, Timpa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-slate-300 text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : isConfirmDelete ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-[11px] text-rose-300 font-medium">
                    Hapus permanen slot ini?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`confirm-delete-${slotId}`}
                      onClick={() => {
                        soundEngine.playUiClick(0.9);
                        onDeleteSlot(slotId);
                        setConfirmAction(null);
                        showStatus(
                          'success',
                          `${getDefaultSlotLabel(slotId)} berhasil dihapus.`
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs cursor-pointer"
                    >
                      Ya, Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-slate-300 text-xs cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.06]">
                  {payload && (
                    <button
                      type="button"
                      data-testid={`btn-load-${slotId}`}
                      onClick={() => {
                        soundEngine.playUiClick(1.2);
                        onLoadPayload(payload, slotId);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Muat
                    </button>
                  )}

                  {canSaveCurrentCareer && (
                    <button
                      type="button"
                      data-testid={`btn-save-${slotId}`}
                      onClick={() => handleSaveSlotClick(slotId)}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {payload ? 'Timpa Simpan' : 'Simpan di Sini'}
                    </button>
                  )}

                  {payload && (
                    <>
                      <button
                        type="button"
                        data-testid={`btn-export-${slotId}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          triggerDownloadSaveJson(payload);
                          showStatus(
                            'success',
                            `File cadangan ${buildExportFilename(payload)} diunduh.`
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-200 font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Export .JSON
                      </button>

                      <button
                        type="button"
                        data-testid={`btn-delete-${slotId}`}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setConfirmAction({ type: 'DELETE', slotId });
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-medium text-xs transition-colors whitespace-nowrap cursor-pointer ml-auto"
                      >
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface SaveLoadHubModalProps extends SaveLoadSlotsPanelProps {
  onClose: () => void;
}

export function SaveLoadHubModal({
  onClose,
  ...panelProps
}: SaveLoadHubModalProps) {
  return (
    <div
      data-testid="save-load-hub-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] bg-[#0A1324] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              Penyimpanan &amp; Slot Karier
            </h3>
            <p className="text-xs text-slate-400">
              Auto-Save otomatis, 3 Slot Save manual, dan cadangan file .JSON lintas perangkat
            </p>
          </div>
          <button
            type="button"
            data-testid="btn-close-saveload-modal"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto">
          <SaveLoadSlotsPanel {...panelProps} />
        </div>
      </div>
    </div>
  );
}
