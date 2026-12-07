export type StrokeOrderPackStatus = {
  available: boolean;
  installed: boolean;
  packId: string;
  version?: string;
  sizeBytes?: number;
};

export type StrokeOrderPackProgress = {
  loaded: number;
  total: number;
  percent: number;
};

type WorkerReply =
  | ({ kind: "status" } & StrokeOrderPackStatus)
  | ({ kind: "started"; packId: string; version: string; total: number })
  | ({ kind: "progress" } & StrokeOrderPackProgress)
  | ({ kind: "done"; installed: true; packId: string; version: string; total: number })
  | ({ kind: "cancel-requested"; cancelled: boolean })
  | ({ kind: "error"; code: string });

async function activeResourceWorker(): Promise<ServiceWorker> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("SERVICE_WORKER_UNAVAILABLE");
  }
  const container = navigator.serviceWorker;
  if (container.controller) return container.controller;

  let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;
  try {
    const registration = await Promise.race([
      container.ready,
      new Promise<never>((_, reject) => {
        timeoutId = globalThis.setTimeout(
          () => reject(new Error("SERVICE_WORKER_READY_TIMEOUT")),
          3500
        );
      }),
    ]);
    const worker = container.controller || registration.active;
    if (!worker) throw new Error("SERVICE_WORKER_NOT_ACTIVE");
    return worker;
  } finally {
    if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
  }
}

function makeChannel() {
  if (typeof MessageChannel === "undefined") throw new Error("MESSAGE_CHANNEL_UNAVAILABLE");
  const channel = new MessageChannel();
  channel.port1.start();
  return channel;
}

export async function getStrokeOrderPackStatus(): Promise<StrokeOrderPackStatus> {
  const worker = await activeResourceWorker();
  const channel = makeChannel();
  return new Promise((resolve, reject) => {
    const timeout = globalThis.setTimeout(() => {
      channel.port1.close();
      reject(new Error("RESOURCE_STATUS_TIMEOUT"));
    }, 3500);
    channel.port1.onmessage = (event: MessageEvent<WorkerReply>) => {
      const message = event.data;
      if (message?.kind === "status") {
        globalThis.clearTimeout(timeout);
        channel.port1.close();
        resolve(message);
      } else if (message?.kind === "error") {
        globalThis.clearTimeout(timeout);
        channel.port1.close();
        reject(new Error(message.code));
      }
    };
    channel.port1.onmessageerror = () => {
      globalThis.clearTimeout(timeout);
      channel.port1.close();
      reject(new Error("RESOURCE_STATUS_MESSAGE_INVALID"));
    };
    try {
      worker.postMessage(
        { type: "KANJI5_RESOURCE_PACK_STATUS", packId: "stroke-order-library" },
        [channel.port2]
      );
    } catch (error) {
      globalThis.clearTimeout(timeout);
      channel.port1.close();
      reject(error instanceof Error ? error : new Error("RESOURCE_STATUS_REQUEST_FAILED"));
    }
  });
}

export function beginStrokeOrderPackDownload(
  onProgress: (progress: StrokeOrderPackProgress) => void
): { promise: Promise<void>; cancel: () => void } {
  let worker: ServiceWorker | null = null;
  let cancelledBeforeStart = false;
  let cancelSent = false;
  let requestPort: MessagePort | null = null;

  const promise = (async () => {
    worker = await activeResourceWorker();
    if (cancelledBeforeStart) throw new Error("DOWNLOAD_CANCELLED");
    const channel = makeChannel();
    requestPort = channel.port1;
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timeout);
        requestPort?.close();
        requestPort = null;
        if (error) reject(error);
        else resolve();
      };
      const timeout = globalThis.setTimeout(() => {
        finish(new Error("RESOURCE_DOWNLOAD_TIMEOUT"));
      }, 10 * 60 * 1000);

      channel.port1.onmessage = (event: MessageEvent<WorkerReply>) => {
        const message = event.data;
        if (!message) return;
        if (message.kind === "progress") {
          onProgress({
            loaded: message.loaded,
            total: message.total,
            percent: message.percent,
          });
        } else if (message.kind === "done") {
          onProgress({ loaded: message.total, total: message.total, percent: 100 });
          finish();
        } else if (message.kind === "error") {
          finish(new Error(message.code));
        }
      };
      channel.port1.onmessageerror = () => finish(new Error("RESOURCE_DOWNLOAD_MESSAGE_INVALID"));
      try {
        worker?.postMessage(
          { type: "KANJI5_RESOURCE_PACK_DOWNLOAD", packId: "stroke-order-library" },
          [channel.port2]
        );
      } catch (error) {
        finish(error instanceof Error ? error : new Error("RESOURCE_DOWNLOAD_REQUEST_FAILED"));
      }
    });
  })();

  const cancel = () => {
    if (cancelSent) return;
    cancelSent = true;
    if (!worker) {
      cancelledBeforeStart = true;
      return;
    }
    try {
      const channel = makeChannel();
      worker.postMessage(
        { type: "KANJI5_RESOURCE_PACK_CANCEL", packId: "stroke-order-library" },
        [channel.port2]
      );
      channel.port1.close();
    } catch {
      // The original request port will still resolve or time out.
    }
  };

  return { promise, cancel };
}
