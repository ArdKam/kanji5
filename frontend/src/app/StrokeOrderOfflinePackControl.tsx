import { useEffect, useState } from "react";
import { formatNumber, t, type Language } from "./i18n";
import {
  cancelStrokeOrderPackInstall,
  getStrokeOrderPackStatus,
  installStrokeOrderPack,
  removeStrokeOrderPack,
  type StrokeOrderPackProgress,
  type StrokeOrderPackStatus,
} from "./stroke-order-resource-manager";
import { invalidateStrokeOrderPackCache } from "./stroke-order-core";

type Props = { language: Language };

function formatBytes(bytes: number, language: Language): string {
  const mebibytes = Math.round(Math.max(0, bytes) / 104857.6) / 10;
  return formatNumber(mebibytes, language) + " MiB";
}

export function StrokeOrderOfflinePackControl({ language }: Props) {
  const [status, setStatus] = useState<StrokeOrderPackStatus | null>(null);
  const [operation, setOperation] = useState<"idle" | "installing" | "removing">("idle");
  const [progress, setProgress] = useState<StrokeOrderPackProgress | null>(null);
  const [error, setError] = useState("");
  const [storageWarning, setStorageWarning] = useState(false);

  async function refreshStatus() {
    try {
      const next = await getStrokeOrderPackStatus();
      setStatus(next);
    } catch {
      setStatus({ available: false, installed: false });
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  async function install() {
    if (!status?.available || operation !== "idle") return;
    setError("");
    setStorageWarning(false);
    setOperation("installing");
    setProgress({ stage: "starting" });

    try {
      const storage = navigator.storage;
      if (storage?.estimate) {
        const estimate = await storage.estimate().catch(() => null);
        if (
          typeof estimate?.quota === "number" &&
          typeof estimate.usage === "number" &&
          typeof status.sizeBytes === "number" &&
          estimate.quota - estimate.usage < status.sizeBytes * 1.15
        ) {
          throw new Error("STROKE_ORDER_INSUFFICIENT_STORAGE");
        }
      }
      if (storage?.persist) {
        const persisted = await storage.persist().catch(() => false);
        setStorageWarning(!persisted);
      } else {
        setStorageWarning(true);
      }

      const installed = await installStrokeOrderPack(nextProgress => {
        setProgress(nextProgress);
      });
      invalidateStrokeOrderPackCache();
      setStatus(installed);
      setProgress({ stage: "ready" });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      if (message === "STROKE_ORDER_RESOURCE_OPERATION_CANCELLED") {
        setProgress(null);
      } else if (message === "STROKE_ORDER_INSUFFICIENT_STORAGE") {
        setError(t("strokeOrderOfflineStorageFull", language));
        setProgress(null);
      } else {
        setError(t("strokeOrderOfflineError", language));
        setProgress(null);
      }
      await refreshStatus();
    } finally {
      setOperation("idle");
    }
  }

  async function remove() {
    if (operation !== "idle") return;
    setError("");
    setOperation("removing");
    try {
      await removeStrokeOrderPack();
      invalidateStrokeOrderPackCache();
      await refreshStatus();
      setProgress(null);
    } catch {
      setError(t("strokeOrderOfflineError", language));
    } finally {
      setOperation("idle");
    }
  }

  const downloadingBytes = progress?.stage === "download" || progress?.stage === "download-started";
  const verifying = progress?.stage === "verifying" || progress?.stage === "verify";
  const progressText = downloadingBytes
    ? t("strokeOrderOfflineDownloading", language) + " " +
      formatBytes(progress?.loadedBytes || 0, language) + " / " +
      formatBytes(progress?.totalBytes || status?.sizeBytes || 0, language)
    : verifying
      ? t("strokeOrderOfflineVerifying", language)
      : operation === "removing"
        ? t("saving", language)
        : null;

  return (
    <section className="stroke-order-offline-pack" aria-labelledby="stroke-order-offline-title">
      <div className="stroke-order-offline-pack-heading">
        <strong id="stroke-order-offline-title">{t("strokeOrderOfflineTitle", language)}</strong>
        {status?.sizeBytes ? <span>{formatBytes(status.sizeBytes, language)}</span> : null}
      </div>
      <p>{t("strokeOrderOfflineHint", language)}</p>

      {status?.installed ? (
        <p className="stroke-order-offline-pack-ready" role="status">
          {t("strokeOrderOfflineReady", language)}
        </p>
      ) : null}
      {!status?.available ? (
        <p className="stroke-order-offline-pack-status" role="status">
          {t("strokeOrderOfflineUnavailable", language)}
        </p>
      ) : null}
      {progressText ? <p className="stroke-order-offline-pack-status" role="status" aria-live="polite">{progressText}</p> : null}
      {storageWarning && operation !== "installing" ? (
        <p className="stroke-order-offline-pack-status">{t("strokeOrderOfflineStorageWarning", language)}</p>
      ) : null}
      {error ? <p className="stroke-order-offline-pack-error" role="alert">{error}</p> : null}

      <div className="stroke-order-offline-pack-actions">
        {operation === "installing" ? (
          <button className="button secondary" type="button" onClick={cancelStrokeOrderPackInstall}>
            {t("strokeOrderOfflineCancel", language)}
          </button>
        ) : status?.installed ? (
          <button className="button secondary" type="button" onClick={() => void remove()}>
            {t("strokeOrderOfflineRemove", language)}
          </button>
        ) : status?.available ? (
          <button className="button secondary" type="button" onClick={() => void install()} disabled={operation !== "idle"}>
            {t("strokeOrderOfflineDownload", language)}
          </button>
        ) : null}
      </div>
    </section>
  );
}
