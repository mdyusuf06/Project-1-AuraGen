"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { createAuraGenWsService, WS_STATUS } from "../services/wsService.js";

export { WS_STATUS };

const DEFAULT_WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080";

/**
 * =============================================================================
 * Component Stream Chunk Buffer System
 * =============================================================================
 * Collects streamed `component_chunk` WebSocket messages per `streamId`,
 * stores each fragment by numeric `index` (handling out-of-order or duplicate
 * arrivals safely), and concatenates the final React component source ONLY when
 * the complete payload has arrived with zero missing chunk indices.
 */
export function createComponentChunkBuffer() {
  // Map<streamId, { chunks: Map<number, string>, totalChunks: number | null, maxIndex: number, isFinalFlagged: boolean, startedAt: number }>
  const streams = new Map();
  const completedStreams = new Set();

  function getStreamKey(msg) {
    return String(msg?.streamId || msg?.requestId || msg?.generationId || msg?.sessionId || "default");
  }

  function ensureStream(streamId) {
    let entry = streams.get(streamId);
    if (!entry) {
      entry = {
        chunks: new Map(),
        totalChunks: null,
        maxIndex: -1,
        isFinalFlagged: false,
        startedAt: Date.now()
      };
      streams.set(streamId, entry);
    }
    return entry;
  }

  function hasContiguousChunks(entry, expectedCount) {
    if (expectedCount <= 0) return false;
    for (let i = 0; i < expectedCount; i++) {
      if (!entry.chunks.has(i)) {
        return false;
      }
    }
    return true;
  }

  function assemble(entry, expectedCount) {
    const parts = new Array(expectedCount);
    for (let i = 0; i < expectedCount; i++) {
      parts[i] = entry.chunks.get(i) ?? "";
    }
    return parts.join("");
  }

  /**
   * Buffers a `component_chunk` packet by its numeric `index`.
   * Returns `{ complete: false }` for partial streams so callers never
   * compile incomplete JSX, or `{ complete: true, code, ... }` once complete.
   */
  function pushChunk(msg) {
    if (!msg || typeof msg !== "object") {
      return { complete: false, ignored: true };
    }

    const streamId = getStreamKey(msg);
    // If a fresh stream starts at index 0 after an earlier completed one, allow reuse
    const rawIdx = msg.index ?? msg.chunkIndex;
    const index = Number(rawIdx);
    if (!Number.isInteger(index) || index < 0) {
      return { complete: false, ignored: true, streamId };
    }

    if (index === 0 && completedStreams.has(streamId) && !streams.has(streamId)) {
      completedStreams.delete(streamId);
    }

    const chunkText =
      typeof msg.chunk === "string"
        ? msg.chunk
        : typeof msg.delta === "string"
        ? msg.delta
        : typeof msg.data === "string"
        ? msg.data
        : typeof msg.content === "string"
        ? msg.content
        : typeof msg.code === "string"
        ? msg.code
        : "";

    const entry = ensureStream(streamId);
    entry.chunks.set(index, chunkText);
    if (index > entry.maxIndex) {
      entry.maxIndex = index;
    }

    if (Number.isInteger(msg.totalChunks) && msg.totalChunks > 0) {
      entry.totalChunks = msg.totalChunks;
    }
    if (msg.isFinal === true || msg.final === true || msg.done === true) {
      entry.isFinalFlagged = true;
    }

    const expectedTotal =
      entry.totalChunks !== null
        ? entry.totalChunks
        : entry.isFinalFlagged
        ? entry.maxIndex + 1
        : null;

    if (
      expectedTotal !== null &&
      (entry.isFinalFlagged || entry.totalChunks !== null) &&
      hasContiguousChunks(entry, expectedTotal)
    ) {
      const code = assemble(entry, expectedTotal);
      streams.delete(streamId);
      completedStreams.add(streamId);
      return {
        complete: true,
        streamId,
        code,
        chunkCount: expectedTotal,
        totalChunks: expectedTotal,
        receivedChunks: expectedTotal
      };
    }

    return {
      complete: false,
      streamId,
      receivedChunks: entry.chunks.size,
      totalChunks: entry.totalChunks,
      bufferedChars: Array.from(entry.chunks.values()).reduce((sum, s) => sum + s.length, 0)
    };
  }

  /**
   * Finalizes a stream on `{ type: "component" }` or `{ type: "component_complete" }`.
   * Concatenates buffered chunks if `msg.code` wasn't sent directly.
   */
  function finalizeStream(msg) {
    const streamId = getStreamKey(msg);
    const entry = streams.get(streamId);

    if (typeof msg?.code === "string" && msg.code.length > 0) {
      streams.delete(streamId);
      completedStreams.add(streamId);
      return {
        complete: true,
        alreadyEmitted: false,
        streamId,
        code: msg.code,
        chunkCount: entry ? entry.chunks.size : 1
      };
    }

    if (!entry) {
      if (completedStreams.has(streamId)) {
        return { complete: false, alreadyEmitted: true, streamId };
      }
      return { complete: false, alreadyEmitted: false, streamId };
    }

    const expectedTotal = entry.totalChunks ?? entry.maxIndex + 1;
    if (!hasContiguousChunks(entry, expectedTotal)) {
      return {
        complete: false,
        incompleteGap: true,
        streamId,
        receivedChunks: entry.chunks.size,
        expectedTotal
      };
    }

    const code = assemble(entry, expectedTotal);
    streams.delete(streamId);
    completedStreams.add(streamId);
    return {
      complete: true,
      alreadyEmitted: false,
      streamId,
      code,
      chunkCount: expectedTotal
    };
  }

  function clearStream(streamId) {
    if (streamId) {
      streams.delete(String(streamId));
      completedStreams.delete(String(streamId));
    } else {
      streams.clear();
      completedStreams.clear();
    }
  }

  function getSnapshot(streamId = "default") {
    const entry = streams.get(String(streamId));
    if (!entry) return null;
    const indices = Array.from(entry.chunks.keys()).sort((a, b) => a - b);
    return {
      streamId: String(streamId),
      receivedChunks: entry.chunks.size,
      totalChunks: entry.totalChunks,
      indices,
      preview: indices.map((idx) => entry.chunks.get(idx)).join("")
    };
  }

  return {
    pushChunk,
    finalizeStream,
    clearStream,
    getSnapshot,
    get activeStreamCount() {
      return streams.size;
    }
  };
}

/**
 * Routes an incoming raw WebSocket message through the component_chunk buffer.
 * Returns `{ forwardMessage, streamState }` where `forwardMessage` is `null` for
 * intermediate `component_chunk` frames (preventing premature compilation).
 */
export function processIncomingWsMessage(msg, chunkBuffer) {
  if (!msg || typeof msg !== "object") {
    return { forwardMessage: null, streamState: null };
  }

  const msgType = String(msg.type || "").toLowerCase();
  const streamId = String(
    msg.streamId || msg.requestId || msg.generationId || msg.sessionId || "default"
  );

  if (msgType === "generation_started") {
    chunkBuffer.clearStream(streamId);
    return {
      forwardMessage: msg,
      streamState: {
        isStreaming: true,
        streamId,
        receivedChunks: 0,
        totalChunks: null,
        bufferedChars: 0
      }
    };
  }

  if (msgType === "component_chunk") {
    const res = chunkBuffer.pushChunk(msg);
    if (!res.complete) {
      return {
        forwardMessage: null, // Do NOT compile or forward partial chunks as complete component
        streamState: {
          isStreaming: true,
          streamId: res.streamId || streamId,
          receivedChunks: res.receivedChunks ?? 0,
          totalChunks: res.totalChunks ?? null,
          bufferedChars: res.bufferedChars ?? 0
        }
      };
    }

    return {
      forwardMessage: {
        ...msg,
        type: "component",
        code: res.code,
        streamId: res.streamId,
        chunkCount: res.chunkCount,
        streamed: true
      },
      streamState: {
        isStreaming: false,
        streamId: res.streamId,
        receivedChunks: res.chunkCount,
        totalChunks: res.totalChunks,
        bufferedChars: res.code.length,
        completedCode: res.code
      }
    };
  }

  if (msgType === "component_complete" || msgType === "component") {
    const finalized = chunkBuffer.finalizeStream(msg);
    if (!finalized.complete) {
      return {
        forwardMessage: null,
        streamState: finalized.alreadyEmitted ? { isStreaming: false, streamId } : null
      };
    }

    return {
      forwardMessage: {
        ...msg,
        type: "component",
        code: finalized.code,
        streamId: finalized.streamId,
        chunkCount: finalized.chunkCount,
        streamed: finalized.chunkCount > 1
      },
      streamState: {
        isStreaming: false,
        streamId: finalized.streamId,
        receivedChunks: finalized.chunkCount,
        totalChunks: finalized.chunkCount,
        bufferedChars: finalized.code.length,
        completedCode: finalized.code
      }
    };
  }

  if (msgType === "validation_failed" || msgType === "error" || msgType === "revert" || msgType === "reverted") {
    chunkBuffer.clearStream(msg.sessionId || msg.streamId ? streamId : undefined);
    return {
      forwardMessage: msg,
      streamState: {
        isStreaming: false,
        streamId,
        receivedChunks: 0,
        totalChunks: null,
        bufferedChars: 0
      }
    };
  }

  return { forwardMessage: msg, streamState: null };
}

/**
 * React hook for managing AuraGen's WebSocket connection state machine
 * (CONNECTING, CONNECTED, RECONNECTING, DISCONNECTED) with exponential backoff
 * and real-time indexed `component_chunk` stream buffering.
 *
 * @param {string} [url] - WebSocket endpoint URL
 * @param {object} [options] - Exponential backoff options
 */
export function useWebSocket(url = DEFAULT_WS_URL, options = {}) {
  const [status, setStatus] = useState(WS_STATUS.DISCONNECTED);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [nextReconnectDelayMs, setNextReconnectDelayMs] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamProgress, setStreamProgress] = useState({
    streamId: null,
    receivedChunks: 0,
    totalChunks: null,
    bufferedChars: 0
  });
  const [lastCompletedCode, setLastCompletedCode] = useState(null);

  const serviceRef = useRef(null);
  const pendingListenersRef = useRef(new Set());
  const chunkBufferRef = useRef(null);
  if (!chunkBufferRef.current) {
    chunkBufferRef.current = createComponentChunkBuffer();
  }

  useEffect(() => {
    const service = createAuraGenWsService(url, options);
    serviceRef.current = service;

    const unsubRouter = service.onMessage((rawMsg) => {
      const { forwardMessage, streamState } = processIncomingWsMessage(
        rawMsg,
        chunkBufferRef.current
      );

      if (streamState) {
        setIsStreaming(Boolean(streamState.isStreaming));
        setStreamProgress({
          streamId: streamState.streamId,
          receivedChunks: streamState.receivedChunks,
          totalChunks: streamState.totalChunks,
          bufferedChars: streamState.bufferedChars
        });
        if (typeof streamState.completedCode === "string") {
          setLastCompletedCode(streamState.completedCode);
        }
      }

      if (forwardMessage) {
        for (const listener of pendingListenersRef.current) {
          try {
            listener(forwardMessage);
          } catch (err) {
            console.error("[AuraGen WS] Subscriber listener error:", err);
          }
        }
      }
    });

    const unsubStatus = service.onStatusChange(
      ({ status: nextStatus, reconnectAttempt: attempt, nextReconnectDelayMs: delayMs }) => {
        setStatus(nextStatus);
        setReconnectAttempt(attempt);
        setNextReconnectDelayMs(delayMs || 0);
      }
    );

    service.connect();

    return () => {
      unsubStatus();
      unsubRouter();
      chunkBufferRef.current?.clearStream();
      service.disconnect();
      serviceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const sendTelemetry = useCallback((telemetryPayload) => {
    if (!serviceRef.current) return false;
    return serviceRef.current.sendTelemetry(telemetryPayload);
  }, []);

  const sendGenerateRequest = useCallback((payload) => {
    if (!serviceRef.current) return false;
    return serviceRef.current.sendGenerateRequest(payload);
  }, []);

  const sendRevert = useCallback((sessionId, formValues) => {
    chunkBufferRef.current?.clearStream(sessionId);
    setIsStreaming(false);
    if (!serviceRef.current) return false;
    return serviceRef.current.sendRevert(sessionId, formValues);
  }, []);

  const onMessage = useCallback((callback) => {
    if (typeof callback !== "function") return () => {};

    pendingListenersRef.current.add(callback);
    return () => {
      pendingListenersRef.current.delete(callback);
    };
  }, []);

  const clearStreamBuffer = useCallback((streamId) => {
    chunkBufferRef.current?.clearStream(streamId);
    setIsStreaming(false);
    setStreamProgress({
      streamId: null,
      receivedChunks: 0,
      totalChunks: null,
      bufferedChars: 0
    });
  }, []);

  const reconnect = useCallback(() => {
    chunkBufferRef.current?.clearStream();
    serviceRef.current?.reconnect();
  }, []);

  return {
    status,
    WS_STATUS,
    isConnected: status === WS_STATUS.CONNECTED,
    reconnectAttempt,
    nextReconnectDelayMs,
    isStreaming,
    streamProgress,
    lastCompletedCode,
    clearStreamBuffer,
    sendTelemetry,
    sendGenerateRequest,
    sendRevert,
    onMessage,
    reconnect
  };
}
