import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { activateDevice } from '../../lib/auth/writeKey';
import { dispatchWriteKeyEnroll } from '../../lib/db/writeBridge';

interface DeviceActivationModalProps {
  isOpen: boolean;
  userId: string;
  onClose: () => void;
  /** Called once the write key is registered (dispatch accepted). */
  onActivated: () => void;
}

/**
 * Device activation — one recovery-code paste unlocks trusted writes from
 * this browser. The account's ingest identity is protected by a device write
 * key (ECDSA P-256): profile saves, posts, comments and image uploads are
 * signed with it so the publicly-bundled trigger token can never forge
 * content under this identity. New devices activate by proving possession of
 * the recovery code — the code is NOT consumed and stays valid for password
 * resets.
 */
export const DeviceActivationModal: React.FC<DeviceActivationModalProps> = ({
  isOpen,
  userId,
  onClose,
  onActivated,
}) => {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const err = await activateDevice(userId, code, (p) => dispatchWriteKeyEnroll(userId, p));
      if (err) {
        setError(err);
      } else {
        setCode('');
        onActivated();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => { if (!submitting) onClose(); }}
      >
        <motion.div
          initial={{ scale: 0.96, y: 8 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg shrink-0">🔐</div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Activate this device</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Your account signs every edit with a device key. Paste your recovery code once to register this browser — your posts, profile edits and image uploads then carry that signature.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Recovery code</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="FL-XXXX-XXXX-XXXX"
              autoFocus
              disabled={submitting}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
            {error && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
              Find it on your Recovery Card (FL-XXXX-XXXX-XXXX). The code stays valid — activation never consumes it.
            </p>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Later
            </button>
            <button
              onClick={submit}
              disabled={submitting || code.trim().length < 10}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-sm"
            >
              {submitting ? 'Activating…' : 'Activate device'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
};
