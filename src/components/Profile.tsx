// Administrator Profile screen, rendered by the Dashboard shell for activeNav 'Profile' ('Settings' aliases to it).
// The only editable thing here is the avatar: it arrives as currentAvatar, commits back through onAvatarChange and
// is persisted by Dashboard under the localStorage key 'admin_avatar'; a reload re-seeds it from that key.
// Directory attributes, the SSO wording and every audit/identity toast are static mock copy - there is no backend.
import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Trash2,
  ImagePlus,
  Check,
  Lock,
  BadgeCheck,
  Mail,
  Store,
  ShieldCheck,
  Info,
  ArrowLeft,
  X,
  RotateCcw,
} from 'lucide-react';
import { NO_AVATAR, OPERATOR } from './operator';

// ------------------------------------------------------------------ component contract

interface ProfileProps {
  /** Active avatar: an image path or a staged data URL - NO_AVATAR means default initials, no photo. */
  currentAvatar: string;
  /** Commits an avatar upward; Dashboard mirrors it into localStorage so a fresh mount restores it. */
  onAvatarChange: (newAvatar: string) => void;
  /** Closes the screen by moving the shell back to the home dashboard. */
  onBackToDashboard: () => void;
  showToast: (msg: string) => void;
}

export default function Profile({
  currentAvatar,
  onAvatarChange,
  onBackToDashboard,
  showToast,
}: ProfileProps) {
  // ------------------------------------------------------------------ staged avatar state

  // Working copy of the avatar: every upload/drag edits this, Save publishes it, Cancel discards it.
  const [previewAvatar, setPreviewAvatar] = useState<string>(currentAvatar);
  const [isDragging, setIsDragging] = useState(false);
  const [removeModalOpen, setRemoveModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Shipped headshot: the target of "Restore Headshot" and the onError fallback below.
  const defaultHeadshot = OPERATOR.headshot;

  // ------------------------------------------------------------------ file staging (picker and dropzone)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Shared by the file input and the dropzone so both paths validate identically.
  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Please upload an image file (PNG, JPG, or WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('File size exceeds 5MB limit.');
      return;
    }

    // Encode locally as a base64 data URL - the bytes never leave the browser, only the preview changes.
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewAvatar(reader.result);
        showToast('Photo staged. Click "Save Avatar Changes" to persist.');
      }
    };
    reader.readAsDataURL(file);
  };

  // Drag handlers only drive the dashed highlight; the drop feeds the same processFile path.
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // ------------------------------------------------------------------ publish, revert and read-only guards

  // NO_AVATAR is the initials sentinel the shell renders as the default tile; staged and committed value move together.
  const handleConfirmRemove = () => {
    setPreviewAvatar(NO_AVATAR);
    onAvatarChange(NO_AVATAR);
    setRemoveModalOpen(false);
    showToast(`Profile photo removed. Reverted to default initials (${OPERATOR.initials}). Audit event IAM_AVATAR_REVOKED recorded.`);
  };

  // Skips the staged/Save flow entirely - the restore is applied to the shell on click.
  const handleRestoreDefaultHeadshot = () => {
    setPreviewAvatar(defaultHeadshot);
    onAvatarChange(defaultHeadshot);
    showToast('Restored active operational headshot.');
  };

  // Publishes whatever is staged; Dashboard performs the localStorage write, which large data URLs can overflow.
  const handleSave = () => {
    onAvatarChange(previewAvatar);
    showToast('Profile photo updated successfully and synchronized.');
  };

  const handleCancel = () => {
    // Drops the staged copy back to the published avatar before leaving the screen.
    setPreviewAvatar(currentAvatar);
    showToast('Unsaved changes discarded.');
    onBackToDashboard();
  };

  // Directory rows are plain divs, so this is the only feedback an "edit" attempt gets.
  const handleReadOnlyClick = (fieldName: string) => {
    showToast(`${fieldName} is managed via Federated SSO and cannot be modified.`);
  };

  // ------------------------------------------------------------------ render

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* ------------------------------------------------------------------ offscreen picker + page header */}
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Page Header */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Administrator Profile
          </h2>
          <button
            onClick={onBackToDashboard}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#094777] bg-white border border-slate-200/80 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-1 max-w-4xl leading-relaxed">
          Review your enterprise identity credentials. In accordance with organizational governance, administrative roles and directory attributes are managed via Federated SSO; only profile imagery is self-service.
        </p>
      </div>

      {/* Main Grid: Avatar & Identity Photo (Left) + Directory Credentials (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ================= LEFT CARD: AVATAR & IDENTITY PHOTO ================= */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Avatar & Identity Photo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              This photograph serves as your verified administrative identity badge across logs, review approvals, and incident triage.
            </p>

            {/* ------------------------------------------------------------------ staged preview, upload and remove/restore controls */}
            {/* Active Operational Headshot Card */}
            <div className="mt-5 border border-slate-200/90 rounded-xl overflow-hidden flex flex-col sm:flex-row items-center sm:items-stretch bg-white">
              <div className="w-36 h-48 sm:w-44 sm:h-52 shrink-0 bg-slate-100 overflow-hidden relative flex items-center justify-center">
                {/* The staged value drives the tile: NO_AVATAR renders the initials block, anything else is an <img> src */}
                {previewAvatar === NO_AVATAR ? (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#094777] to-[#052945] text-white p-4 text-center">
                    <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-2xl font-bold tracking-wider mb-2">
                      {OPERATOR.initials}
                    </div>
                    <div className="text-[10px] uppercase font-bold tracking-wider text-slate-300">
                      Default Initials
                    </div>
                    <div className="text-[9px] text-slate-400 mt-0.5">
                      No Photo Active
                    </div>
                  </div>
                ) : (
                  <img
                    src={previewAvatar}
                    alt="Active Operational Headshot"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      // Fallback if image fails
                      e.currentTarget.src = defaultHeadshot;
                    }}
                  />
                )}
              </div>

              <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 min-w-0">
                <div>
                  <div className="text-xs font-bold text-slate-900 tracking-tight">
                    Active Operational Headshot
                  </div>
                  <div className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase mt-1.5 leading-relaxed">
                    PNG, JPG, OR WEBP. MAXIMUM FILE SIZE 5MB. RECOMMENDED MINIMUM RESOLUTION 400×400PX SQUARE.
                  </div>
                  {previewAvatar === NO_AVATAR && (
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200/60 rounded text-[10px] font-medium">
                      <span>Identity reverted to default initials ({OPERATOR.initials})</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 mt-5">
                  {/* The picker element is never displayed; every entry point clicks it through the ref */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-[#094777] hover:bg-[#07385e] text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-2 cursor-pointer shadow-xs transition-colors active:scale-98"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload New Photo</span>
                  </button>

                  {/* Remove and restore are the two states of the same slot: initials offer restore, a photo offers removal */}
                  {previewAvatar === NO_AVATAR ? (
                    <button
                      type="button"
                      onClick={handleRestoreDefaultHeadshot}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer border border-slate-200 transition-colors active:scale-98"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Restore Headshot</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRemoveModalOpen(true)}
                      className="bg-[#ba1a1a] hover:bg-[#a61e1e] text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors uppercase active:scale-98"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>REMOVE</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------------------ drag & drop dropzone (routes drops to processFile) */}
            {/* Drag & Drop Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-5 border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer group ${
                isDragging
                  ? 'border-[#094777] bg-blue-50/50'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50/40 hover:bg-slate-50/80'
              }`}
            >
              <div className="w-10 h-10 mx-auto rounded-lg bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 group-hover:text-slate-700 shadow-2xs mb-3">
                <ImagePlus className="w-5 h-5 text-slate-600" />
              </div>

              <div className="text-xs text-slate-700 font-medium">
                Drag & drop high-resolution asset here, or{' '}
                <span className="text-[#3b82f6] hover:underline font-semibold cursor-pointer">
                  browse filesystem
                </span>
              </div>

              <div className="text-[11px] text-slate-400 mt-1">
                Direct sync enabled with Identity Vault v4.8
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-end gap-3">
            {/* Cancel drops the staged copy and leaves the screen in one step */}
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="bg-[#094777] hover:bg-[#07385e] text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-2 cursor-pointer shadow-xs transition-colors active:scale-98"
            >
              <Check className="w-4 h-4" />
              <span>Save Avatar Changes</span>
            </button>
          </div>
        </div>

        {/* ================= RIGHT CARD: DIRECTORY CREDENTIALS ================= */}
        <div className="lg:col-span-5 bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Directory Credentials
              </h3>
              <span className="bg-slate-100 text-slate-600 text-[11px] font-semibold px-2 py-0.5 rounded flex items-center gap-1 border border-slate-200/60">
                <Lock className="w-3 h-3 text-slate-500" />
                <span>Read-Only</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Federated enterprise attributes
            </p>

            {/* ------------------------------------------------------------------ read-only directory and security attribute rows */}
            {/* Hard-coded divs rather than disabled inputs, so nothing here can be typed into or submitted. */}
            <div className="space-y-4 mt-5">
              {/* Field 1: Full Name */}
              <div
                onClick={() => handleReadOnlyClick('Full Name')}
                className="cursor-not-allowed group"
                title="Read-Only directory attribute"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Full Name</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Managed via IdP</span>
                  </span>
                </div>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-800 flex items-center justify-between select-none">
                  <span>{OPERATOR.name}</span>
                  <BadgeCheck className="w-4 h-4 text-slate-400" />
                </div>
              </div>

              {/* Field 2: Primary Enterprise Email */}
              <div
                onClick={() => handleReadOnlyClick('Primary Enterprise Email')}
                className="cursor-not-allowed group"
                title="Read-Only directory attribute"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Primary Enterprise Email</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                    <Lock className="w-2.5 h-2.5" />
                    <span>SSO Locked</span>
                  </span>
                </div>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-800 flex items-center justify-between select-none">
                  <span>{OPERATOR.email}</span>
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>

              {/* Field 3: Governance Role & Entitlements */}
              <div
                onClick={() => handleReadOnlyClick('Governance Role & Entitlements')}
                className="cursor-not-allowed group"
                title="Read-Only directory attribute"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Governance Role & Entitlements</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Superuser</span>
                  </span>
                </div>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg p-3 select-none">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Super Administrator</span>
                    <span className="bg-[#0f172a] text-white text-[10px] font-bold tracking-wider px-2 py-0.5 rounded">
                      ALL_ACCESS
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Commerce OS Owner • Multi-Tenant Root Authority
                  </div>
                </div>
              </div>

              {/* Field 4: Assigned Operational Node */}
              <div
                onClick={() => handleReadOnlyClick('Assigned Operational Node')}
                className="cursor-not-allowed group"
                title="Read-Only directory attribute"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Assigned Operational Node</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Provisioned</span>
                  </span>
                </div>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2.5 flex items-center justify-between select-none">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Store className="w-4 h-4 text-slate-600" />
                    <span>{OPERATOR.node}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono font-medium">{OPERATOR.nodeCode}</span>
                </div>
              </div>

              {/* Field 5: Federated SSO Authority */}
              <div
                onClick={() => handleReadOnlyClick('Federated SSO Authority')}
                className="cursor-not-allowed group"
                title="Read-Only directory attribute"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Federated SSO Authority</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                    <Lock className="w-2.5 h-2.5" />
                    <span>OIDC Sync</span>
                  </span>
                </div>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2.5 flex items-center justify-between select-none">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-slate-600" />
                    <span>Google Workspace Enterprise SSO</span>
                  </div>
                  <span className="bg-[#dcfce7] text-[#15803d] text-[10px] font-bold px-2 py-0.5 rounded">
                    2FA Active
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Info Callout Box at bottom */}
          <div className="mt-5 p-3.5 bg-[#f5f5f4] border border-slate-200/80 rounded-xl flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#094777] shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Profile details and role assignments are synchronized with central IT Directory Services. To modify names or administrative permissions, contact your System Administrator.
            </p>
          </div>
        </div>
      </div>

      {/* ================= MODAL: REMOVE PROFILE PHOTO (Matching RemoveProfilePictuer_768cab8d.png) ================= */}
      {removeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-[430px] w-full p-6 shadow-2xl border border-slate-100 relative max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto animate-in zoom-in-95 duration-150">
            {/* Top Close Button */}
            <button
              onClick={() => setRemoveModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                Remove Profile Photo?
              </h3>
              <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mt-0.5">
                IDENTITY REVERSION
              </p>
            </div>

            {/* Body */}
            <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-4">
              Are you sure you want to remove your active profile photo? Your account will revert to default initials <strong className="font-semibold text-slate-900">({OPERATOR.initials})</strong> across all administrative surfaces, audit logs, and team mentions.
            </p>

            {/* Audit log callout */}
            <div className="mt-4 p-3 bg-slate-50 border border-slate-200/70 rounded-xl flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed">
                Audit log will record this change under event code{' '}
                <span className="bg-[#ede9fe] text-[#4338ca] font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded border border-[#ddd6fe] inline-block">
                  IAM_AVATAR_REVOKED
                </span>{' '}
                .
              </div>
            </div>

            {/* Buttons */}
            <div className="mt-6 pt-1 flex items-center justify-end gap-3">
              {/* Both close paths only dismiss the dialog; removal bypasses Save and applies at once */}
              <button
                type="button"
                onClick={() => setRemoveModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                className="px-5 py-2.5 rounded-xl bg-[#ba1a1a] hover:bg-[#9a1515] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-98"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Remove Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
