export type StrokeOrderPackStatus = {
  available: boolean;
  installed: boolean;
  packId?: string;
  version?: string;
  sizeBytes?: number;
  resourceCount?: number;
};

export type StrokeOrderPackProgress = {
  stage: string;
  loadedBytes?: number;
  totalBytes?: number;
  error?: string | null;
};

const PACK_ID = "stroke-order";
let activeRequestId = "";
let activeWorker: ServiceWorker | null = null;

async function getActiveWorker(): Promise<ServiceWorker> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("STROKE_ORDER_SERVICE_WORKER_UNAVAILABLE");
  }
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const worker = navigator.serviceWorker.controller || registration?.active;
  if (!registration || !worker) throw new Error("STROKE_ORDER_SERVICE_WORKER_NOT_ACTIVE");
  return worker;
}

function requestWorkerEvent<T>(
  worker: ServiceWorker,
  message: Record<string, unknown>,
  terminalStages: string[],
  onEvent?: (event: StrokeOrderPackProgress & { stage: string; status?: string; [key: string]: unknown }) => void,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const channel = new MessageChannel();
    let settled = false;
    const finish = (error?: Error, value?: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      channel.port1.close();
      if (error) reject(error);
      else resolve(value as T);
    };
    const timeout = window.setTimeout(
      () => finish(new Error("STROKE_ORDER_RESOURCE_REQUEST_TIMEOUT")),
      timeoutMs,
    );
    channel.port1.onmessage = event => {
      const payload = event.data as StrokeOrderPackProgress & {
        stage?: string;
        status?: string;
        [key: string]: unknown;
      };
      if (!payload || typeof payload !== "object") return;
      onEvent?.(payload as StrokeOrderPackProgress & { stage: string; status?: string; [key: string]: unknown });
      if (payload.stage === "error") {
        finish(new Error(String(payload.error || "STROKE_ORDER_RESOURCE_OPERATION_FAILED")));
        return;
      }
      if (payload.stage === "cancelled") {
        finish(new Error("STROKE_ORDER_RESOURCE_OPERATION_CANCELLED"));
        return;
      }
      if (terminalStages.includes(String(payload.stage))) finish(undefined, payload as T);
    };
    worker.postMessage(message, [channel.port2]);
  });
}

export async function getStrokeOrderPackStatus(): Promise<StrokeOrderPackStatus> {
  const worker = await getActiveWorker();
  const response = await requestWorkerEvent<StrokeOrderPackStatus>(
    worker,
    { type: "KANJI5_RESOURCE_PACK_STATUS", packId: PACK_ID },
    ["status"],
  );
  return response;
}

export async function installStrokeOrderPack(
  onProgress?: (progress: StrokeOrderPackProgress) => void,
): Promise<StrokeOrderPackStatus> {
  const worker = await getActiveWorker();
  const requestId = "stroke-order-" + crypto.randomUUID();
  activeRequestId = requestId;
  activeWorker = worker;
  try {
    const response = await requestWorkerEvent<StrokeOrderPackStatus>(
      worker,
      { type: "KANJI5_RESOURCE_PACK_INSTALL", packId: PACK_ID, requestId },
      ["ready"],
      event => onProgress?.(event),
      600000,
    );
    return response;
  } finally {
    activeRequestId = "";
    activeWorker = null;
  }
}

export function cancelStrokeOrderPackInstall(): void {
  if (!activeWorker || !activeRequestId) return;
  activeWorker.postMessage({
    type: "KANJI5_RESOURCE_PACK_CANCEL",
    requestId: activeRequestId,
  });
}

export async function removeStrokeOrderPack(): Promise<void> {
  const worker = await getActiveWorker();
  await requestWorkerEvent(
    worker,
    { type: "KANJI5_RESOURCE_PACK_REMOVE", packId: PACK_ID },
    ["removed"],
  );
}
