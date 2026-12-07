import { useCallback, useEffect, useRef, useState } from "react";
import { formatNumber, t, type Language } from "./i18n";
import {
  beginStrokeOrderPackDownload,
  getStrokeOrderPackStatus,
  type StrokeOrderPackProgress,
  type StrokeOrderPackStatus,
} from "./resource-manager-client";
import { resetStrokeOrderPackAvailabilityCache } from "./stroke-order-core";

function formatProgress(progress: StrokeOrderPackProgress, language: Language) {
  const format = (value: number) => formatNumber(value, language);
  return format(progress.percent) + "% · " + format(progress.loaded) + " / " + format(progress.total) + " bytes";
}

export function StrokeOrderResourceSettings({ language }: { language: Language }) {
  const [status, setStatus] = useState<StrokeOrderPackStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<StrokeOrderPackProgress | null>(null);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const downloadRef = useRef<{ cancel: () => void } | null>(null);
  const mountedRef = useRef(true);

  const refreshStatus = useCallback(async () => {
    setChecking(true);
    setError("");
    try {
      const next = await getStrokeOrderPackStatus();
      if (mountedRef.current) setStatus(next);
    } catch {
      if (mountedRef.current) setStatus(null);
    } finally {
      if (mountedRef.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refreshStatus();
    return () => {
      mountedRef.current = false;
      downloadRef.current?.cancel();
      downloadRef.current = null;
    };
  }, [refreshStatus]);

  const startDownload = async () => {
    if (busy || !status?.available) return;
    setBusy(true);
    setError("");
    setCancelled(false);
    setStorageWarning(false);
    setProgress({ loaded: 0, total: status.sizeBytes || 0, percent: 0 });
    const download = beginStrokeOrderPackDownload(next => {
      if (mountedRef.current) setProgress(next);
    });
    downloadRef.current = download;
    try {
      await download.promise;
      resetStrokeOrderPackAvailabilityCache();
      const storage = navigator.storage;
      if (storage?.persist) {
        let persistent = false;
        try {
          persistent = await storage.persisted();
          if (!persistent) persistent = await storage.persist();
        } catch {
          persistent = false;
        }
        if (mountedRef.current) setStorageWarning(!persistent);
      }
      if (mountedRef.current) {
        setProgress(current => current ? { ...current, percent: 100, loaded: current.total } : current);
        await refreshStatus();
      }
    } catch (reason) {
      const code = String(reason instanceof Error ? reason.message : reason || "");
      if (mountedRef.current) {
        if (code.toLowerCase().includes("cancel")) setCancelled(true);
        else setError(code);
      }
    } finally {
      downloadRef.current = null;
      if (mountedRef.current) setBusy(false);
    }
  };

  const cancelDownload = () => {
    downloadRef.current?.cancel();
  };

  const installed = Boolean(status?.installed);
  const unavailable = !checking && !status?.available;

  return (
    <section className="settings-offline-resources" data-testid="stroke-order-resource-settings" aria-labelledby="stroke-order-library-title">
      <div className="settings-offline-resource-copy">
        <h4 id="stroke-order-library-title">{t("strokeOrderLibraryTitle", language)}</h4>
        <p>{t("strokeOrderLibraryDescription", language)}</p>
        <p>{t("strokeOrderLibraryTransfer", language)}</p>
        <p className="settings-offline-resource-attribution">
          <a href="https://github.com/KanjiVG/kanjivg/tree/422b5538595676da918c288a4230cb5e22a1ee7e/kanji" target="_blank" rel="noreferrer">
            {t("strokeOrderLibraryAttribution", language)}
          </a>
          <span aria-hidden="true"> · </span>
          <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
            {t("strokeOrderLibraryLicense", language)}
          </a>
        </p>
      </div>

      {checking ? (
        <p className="settings-offline-resource-status" role="status">{t("strokeOrderLibraryChecking", language)}</p>
      ) : installed ? (
        <p className="settings-offline-resource-status is-installed" role="status">
          {t("strokeOrderLibraryInstalled", language)}
        </p>
      ) : (
        <p className="settings-offline-resource-status" role="status">
          {t("strokeOrderLibraryNotInstalled", language)}
        </p>
      )}

      {busy && progress ? (
        <div className="settings-offline-resource-progress">
          <div className="settings-offline-resource-progress-label">
            <span>{t("strokeOrderLibraryDownloading", language)}</span>
            <strong>{formatNumber(progress.percent, language)}%</strong>
          </div>
          <progress
            value={progress.percent}
            max={100}
            aria-label={t("strokeOrderLibraryDownloading", language)}
            aria-valuetext={formatProgress(progress, language)}
          />
          <span>{formatProgress(progress, language)}</span>
        </div>
      ) : null}

      {storageWarning ? (
        <p className="settings-offline-resource-warning" role="status">
          {t("strokeOrderLibraryStorageWarning", language)}
        </p>
      ) : null}
      {unavailable ? (
        <p className="settings-offline-resource-error" role="status">{t("strokeOrderLibraryUnavailable", language)}</p>
      ) : null}
      {error ? (
        <p className="settings-offline-resource-error" role="alert">
          {t("strokeOrderLibraryDownloadError", language)}
        </p>
      ) : null}
      {cancelled ? (
        <p className="settings-offline-resource-status" role="status">
          {t("strokeOrderLibraryCancelled", language)}
        </p>
      ) : null}

      <div className="settings-offline-resource-actions">
        {busy ? (
          <button className="button secondary" type="button" onClick={cancelDownload}>
            {t("strokeOrderLibraryCancel", language)}
          </button>
        ) : (
          <button
            className="button secondary"
            type="button"
            onClick={() => void startDownload()}
            disabled={checking || unavailable || !status?.available}
          >
            {t(installed ? "strokeOrderLibraryUpdate" : "strokeOrderLibraryDownload", language)}
          </button>
        )}
        {!busy && (error || cancelled || unavailable) ? (
          <button className="button secondary" type="button" onClick={() => void refreshStatus()}>
            {t("strokeOrderLibraryRetry", language)}
          </button>
        ) : null}
      </div>
    </section>
  );
}
